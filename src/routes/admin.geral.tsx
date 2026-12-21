import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { UsersPanel } from "@/components/UsersPanel";
import { HeroPhotosPanel } from "@/components/HeroPhotosPanel";
import { AdminPageHeader } from "@/components/AdminPageHeader";
import { AdminTabs } from "@/components/AdminTabs";
import { AssignHotelDialog, type AssignUser } from "@/components/AssignHotelDialog";
import { AllBookingsPanel } from "@/components/AllBookingsPanel";
import { ADMIN_TAB_IDS, adminPanelId, adminTabId, resolveAdminTab, type AdminTab } from "@/lib/admin-tabs";
import { requireRole } from "@/lib/auth";
import { toast } from "sonner";
import { Loader2, ShieldCheck, Building2, BedDouble, Users, Trash2, MailPlus, X, LayoutDashboard, Eye, UserPlus, Search } from "lucide-react";

type Hotel={id:string;name:string;city:string;province:string|null;approved:boolean;paused:boolean;image_url:string|null;owner_id:string|null};
type Role="cliente"|"hotel_admin"|"super_admin";
type Invite={email:string;role:"hotel_admin";created_at:string;accepted_at:string|null};
type ViewTotals={today:number;last_7_days:number;last_30_days:number;all_time:number};

const ROLE_LABEL:Record<Role,string>={cliente:"Cliente",hotel_admin:"Gestor de Hotel",super_admin:"Administrador Geral"};

const searchSchema=z.object({aba:z.enum(ADMIN_TAB_IDS).optional().catch(undefined)});

export const Route=createFileRoute("/admin/geral")({validateSearch:zodValidator(searchSchema),beforeLoad:()=>requireRole(["super_admin"]),component:GeneralAdminPage});

function GeneralAdminPage(){
  const search=Route.useSearch();
  const navigate=useNavigate();
  const tab=resolveAdminTab(search.aba);
  const goToTab=(next:AdminTab)=>void navigate({to:"/admin/geral",search:{aba:next}});
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState("");
  const [allowed,setAllowed]=useState(false);
  const [hotels,setHotels]=useState<Hotel[]>([]);
  const [owners,setOwners]=useState<Record<string,string>>({});
  const [assign,setAssign]=useState<{open:boolean;hotelId?:string;user?:AssignUser|null}>({open:false});
  const [profileCount,setProfileCount]=useState(0);
  const [invites,setInvites]=useState<Invite[]>([]);
  const [inviteEmail,setInviteEmail]=useState("");
  const [roomCount,setRoomCount]=useState(0);
  const [meId,setMeId]=useState("");
  const [viewTotals,setViewTotals]=useState<ViewTotals|null>(null);
  const [pendingByHotel,setPendingByHotel]=useState<Record<string,number>>({});
  const [hotelQuery,setHotelQuery]=useState("");

  async function load(){
    const [h,p,r,i]=await Promise.all([
      supabase.from("hotels").select("id,name,city,province,approved,paused,image_url,owner_id").order("created_at",{ascending:false}),
      supabase.from("profiles").select("id",{count:"exact",head:true}),
      supabase.from("rooms").select("id",{count:"exact",head:true}),
      supabase.from("role_invites").select("email,role,created_at,accepted_at").order("created_at",{ascending:false}),
    ]);
    if(h.error) throw h.error;if(p.error) throw p.error;if(r.error) throw r.error;if(i.error) throw i.error;
    setHotels(h.data??[]);
    setProfileCount(p.count??0);
    setRoomCount(r.count??0);
    setInvites((i.data??[]).map(x=>({...x,role:"hotel_admin" as const})));
    // Nomes dos gestores atuais (só para mostrar na lista de hotéis).
    const ownerIds=Array.from(new Set((h.data??[]).map(x=>x.owner_id).filter((x):x is string=>!!x)));
    if(ownerIds.length>0){
      const o=await supabase.from("profiles").select("id,full_name,email").in("id",ownerIds);
      setOwners(Object.fromEntries((o.data??[]).map(x=>[x.id,x.full_name||x.email||"Sem nome"])));
    }else setOwners({});
    // Reservas a aguardar decisão, por hotel (a maioria dos hotéis ainda não tem gestor, por isso quem decide é a administração geral).
    const pb=await supabase.from("bookings").select("hotel_id").eq("status","pending");
    setPendingByHotel(pb.error?{}:(pb.data??[]).reduce<Record<string,number>>((acc,x)=>{acc[x.hotel_id]=(acc[x.hotel_id]??0)+1;return acc;},{}));
    // As visualizações não impedem o resto do painel de carregar.
    const v=await supabase.rpc("site_view_totals");
    setViewTotals(!v.error&&v.data?.[0]?v.data[0]:null);
  }

  useEffect(()=>{
    let active=true;
    (async()=>{
      try{
        const {data:{session}}=await supabase.auth.getSession();
        if(!session?.user){if(active)setLoading(false);return;}
        const {data:profile,error}=await supabase.from("profiles").select("role").eq("id",session.user.id).single();
        if(error) throw error;
        if(profile.role!=="super_admin"){if(active){setAllowed(false);setLoading(false);}return;}
        if(active){setAllowed(true);setMeId(session.user.id);}
        await load();
      }catch(e){toast.error(e instanceof Error?e.message:"Não foi possível carregar a administração.");}
      finally{if(active)setLoading(false);}
    })();
    return()=>{active=false;};
  },[]);

  async function setHotelState(hotel:Hotel,change:{approved?:boolean;paused?:boolean}){
    setBusy(hotel.id);
    const {error}=await supabase.from("hotels").update(change).eq("id",hotel.id);
    if(error) toast.error(error.message); else {await load();toast.success("Estado do hotel actualizado.");}
    setBusy("");
  }
  async function deleteHotel(hotel:Hotel){
    setBusy(hotel.id);
    try {
      const {count,error:countError}=await supabase.from("bookings").select("id",{count:"exact",head:true}).eq("hotel_id",hotel.id);
      if(countError) throw countError;
      if((count??0)>0){
        toast.error("Este hotel tem "+count+" reserva(s) associada(s). Para preservar o histórico, não pode ser eliminado; pause-o em alternativa.");
        return;
      }
      if(!window.confirm("Eliminar definitivamente "+hotel.name+" e os seus quartos? Esta operação não pode ser revertida."))return;
      const {error}=await supabase.from("hotels").delete().eq("id",hotel.id);
      if(error) throw error;
      await load();
      toast.success("Hotel eliminado.");
    } catch(e) {
      toast.error("Não foi possível eliminar: "+(e instanceof Error?e.message:"erro inesperado."));
    } finally {
      setBusy("");
    }
  }
  // Convite por e-mail: se a conta já existe é promovida de imediato; caso contrário o convite
  // fica pendente e o cargo é aplicado quando a pessoa entrar (com o e-mail confirmado).
  async function inviteHotelAdmin(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const email=inviteEmail.trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){toast.error("Indique um e-mail válido.");return;}
    setBusy("invite");
    try{
      const {data:existing,error:profileError}=await supabase.from("profiles").select("id,role").eq("email",email).maybeSingle();
      if(profileError) throw profileError;
      if(existing){
        const existingRole=existing.role as Role;
        if(existingRole!=="cliente"){toast.info("Esta conta já tem o cargo: "+(ROLE_LABEL[existingRole] ?? "outro cargo")+".");return;}
        const {error}=await supabase.from("profiles").update({role:"hotel_admin"}).eq("id",existing.id);
        if(error) throw error;
        toast.success("Conta existente promovida a Gestor de Hotel.");
      }else{
        const {data:{session}}=await supabase.auth.getSession();
        const {error}=await supabase.from("role_invites").upsert(
          {email,role:"hotel_admin",invited_by:session?.user.id ?? null,accepted_at:null},
          {onConflict:"email"},
        );
        if(error) throw error;
        toast.success("Convite registado. A pessoa deve entrar no LUV CONECT com este e-mail para receber o cargo.");
      }
      setInviteEmail("");
      await load();
    }catch(e){toast.error(e instanceof Error?e.message:"Não foi possível registar o convite.");}
    finally{setBusy("");}
  }
  async function cancelInvite(email:string){
    if(!window.confirm("Cancelar o convite para "+email+"?"))return;
    setBusy("invite:"+email);
    const {error}=await supabase.from("role_invites").delete().eq("email",email);
    if(error) toast.error(error.message);else{await load();toast.success("Convite removido.");}
    setBusy("");
  }

  if(loading)return <div className="grid min-h-[50vh] place-items-center"><Loader2 className="animate-spin"/></div>;
  if(!allowed)return <main className="mx-auto max-w-xl p-10 text-center"><ShieldCheck className="mx-auto size-10 text-muted-foreground"/><h1 className="mt-3 text-2xl font-semibold">Acesso restrito</h1><p className="mt-2 text-muted-foreground">A administração geral está disponível exclusivamente para contas super_admin.</p><Button asChild className="mt-5"><Link to="/auth">Entrar / Conta</Link></Button></main>;

  const pendingInvites=invites.filter(i=>!i.accepted_at);
  const acceptedInvites=invites.filter(i=>i.accepted_at);
  const pendingHotels=hotels.filter(h=>!h.approved).length;
  const pendingBookings=Object.values(pendingByHotel).reduce((sum,n)=>sum+n,0);
  const hotelsWithoutManager=hotels.filter(h=>!h.owner_id).length;
  const normalizedQuery=hotelQuery.trim().toLowerCase();
  const visibleHotels=normalizedQuery?hotels.filter(h=>[h.name,h.city,h.province??""].some(v=>v.toLowerCase().includes(normalizedQuery))):hotels;

  const panel=(id:AdminTab,children:React.ReactNode)=>tab===id?<div role="tabpanel" id={adminPanelId(id)} aria-labelledby={adminTabId(id)} tabIndex={0} className="space-y-4 focus-visible:outline-none">{children}</div>:null;
  const statCard=(icon:React.ReactNode,tone:string,value:number,label:string)=><article className="rounded-3xl border bg-card p-5 shadow-soft"><span className={"grid size-10 place-items-center rounded-2xl "+tone}>{icon}</span><p className="mt-4 text-3xl font-extrabold">{value}</p><p className="text-sm text-muted-foreground">{label}</p></article>;
  // Se os totais não carregarem, mostra "—" em vez de um número inventado.
  const viewCard=(label:string,value:number|undefined)=><article key={label} className="rounded-3xl border bg-card p-5 shadow-soft"><span className="grid size-10 place-items-center rounded-2xl bg-primary/10 text-primary"><Eye className="size-5"/></span><p className="mt-4 text-3xl font-extrabold">{value===undefined?"—":value.toLocaleString("pt-PT")}</p><p className="text-sm text-muted-foreground">{label}</p></article>;

  return <main className="admin-panel mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
    <AdminPageHeader
      section="general"
      showGeneral
      eyebrow="LUV CONECT · Controlo da plataforma"
      title="Administração Geral"
      description="Aprove hotéis, acompanhe a actividade da plataforma e administre utilizadores e permissões num só lugar."
    />
    <AdminTabs active={tab} onChange={goToTab} badges={{hoteis:pendingHotels,reservas:pendingBookings,gestores:pendingInvites.length}}/>
    {panel("visao-geral",<>
      <section aria-label="Números da plataforma" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {statCard(<Building2 className="size-5"/>,"bg-primary/10 text-primary",hotels.length,"Hotéis registados")}
        {statCard(<BedDouble className="size-5"/>,"bg-violet-soft text-violet-ink",roomCount,"Quartos registados")}
        {statCard(<Users className="size-5"/>,"bg-success-soft text-success-ink",profileCount,"Utilizadores registados")}
      </section>
      <section aria-label="Visualizações" className="space-y-3">
        <div><h2 className="text-lg font-extrabold">Visualizações do site</h2><p className="text-sm text-muted-foreground">Não contam as visitas de administradores.</p></div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[viewCard("Hoje",viewTotals?.today),viewCard("Últimos 7 dias",viewTotals?.last_7_days),viewCard("Últimos 30 dias",viewTotals?.last_30_days),viewCard("Desde sempre",viewTotals?.all_time)]}</div>
      </section>
      <section aria-label="Pendentes" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <article className="flex items-center justify-between gap-3 rounded-3xl border bg-card p-5 shadow-soft"><div><p className="text-2xl font-extrabold">{pendingBookings}</p><p className="text-sm text-muted-foreground">Reservas a aguardar decisão</p><p className="mt-0.5 text-xs text-muted-foreground">{hotelsWithoutManager} hotel(éis) sem gestor atribuído</p></div><Button variant="outline" className="rounded-full" onClick={()=>goToTab("reservas")}>Ver reservas</Button></article>
        <article className="flex items-center justify-between gap-3 rounded-3xl border bg-card p-5 shadow-soft"><div><p className="text-2xl font-extrabold">{pendingHotels}</p><p className="text-sm text-muted-foreground">Hotéis a aguardar aprovação</p></div><Button variant="outline" className="rounded-full" onClick={()=>goToTab("hoteis")}>Ver hotéis</Button></article>
        <article className="flex items-center justify-between gap-3 rounded-3xl border bg-card p-5 shadow-soft"><div><p className="text-2xl font-extrabold">{pendingInvites.length}</p><p className="text-sm text-muted-foreground">Convites de gestor pendentes</p></div><Button variant="outline" className="rounded-full" onClick={()=>goToTab("gestores")}>Ver convites</Button></article>
      </section>
    </>)}
    {panel("hoteis",
    <section className="rounded-3xl border bg-card p-5 shadow-soft sm:p-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-wider text-primary">Inventário</p><h2 className="mt-1 text-xl font-extrabold">Gestão de hotéis</h2></div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border bg-muted/50 px-3 py-1.5 text-xs font-semibold text-muted-foreground">{hotels.filter(h=>!h.approved).length} pendente(s)</span>
          <Button size="sm" className="rounded-full" onClick={()=>setAssign({open:true})}><UserPlus className="mr-1.5 size-4"/>Atribuir hotel a um utilizador</Button>
        </div>
      </div>
      {hotels.length>0&&<label className="relative mb-4 block"><span className="sr-only">Pesquisar hotéis</span><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><input type="search" value={hotelQuery} onChange={e=>setHotelQuery(e.target.value)} placeholder="Pesquisar por nome, cidade ou província" className="h-11 w-full rounded-2xl border bg-background pl-9 pr-3 sm:max-w-md"/></label>}
      {hotels.length===0?<p className="text-sm text-muted-foreground">Ainda não existem hotéis.</p>:visibleHotels.length===0?<p className="text-sm text-muted-foreground">Nenhum hotel corresponde à pesquisa.</p>:<div className="space-y-3">{visibleHotels.map(h=><article key={h.id} className="rounded-2xl border p-3 transition hover:border-primary/30 sm:p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            {h.image_url ? <img src={h.image_url} alt="" className="size-16 shrink-0 rounded-xl border object-cover sm:size-20"/> : <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground sm:size-20"><Building2 className="size-6"/></span>}
            <div className="min-w-0"><h3 className="truncate font-bold">{h.name}</h3><p className="text-sm text-muted-foreground">{[h.province,h.city].filter(Boolean).join(" · ")}</p><p className="mt-1 text-xs text-muted-foreground">{h.approved?"Aprovado":"A aguardar aprovação"} · {h.paused?"Pausado":"Publicado"}</p><p className="mt-0.5 text-xs text-muted-foreground">Gestor: <span className="font-semibold text-foreground">{h.owner_id?(owners[h.owner_id]??"a carregar…"):"sem gestor"}</span></p></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="rounded-full" onClick={()=>setAssign({open:true,hotelId:h.id})}><UserPlus className="mr-1.5 size-4"/>{h.owner_id?"Mudar gestor":"Atribuir gestor"}</Button>
            <Button asChild size="sm" className="rounded-full"><a href={"/admin/hotel?hotel="+encodeURIComponent(h.id)}><LayoutDashboard className="mr-1.5 size-4"/>Painel do hotel{pendingByHotel[h.id]?" · "+pendingByHotel[h.id]+" pendente(s)":""}</a></Button>
            {!h.approved&&<Button size="sm" className="rounded-full" disabled={busy===h.id} onClick={()=>void setHotelState(h,{approved:true,paused:false})}>Aprovar</Button>}
            {h.approved&&<Button size="sm" variant="outline" className="rounded-full" disabled={busy===h.id} onClick={()=>void setHotelState(h,{paused:!h.paused})}>{h.paused?"Reactivar":"Pausar"}</Button>}
            <Button size="icon" variant="destructive" className="rounded-full" aria-label="Eliminar hotel" disabled={busy===h.id} onClick={()=>void deleteHotel(h)}><Trash2 className="size-4"/></Button>
          </div>
        </div>
      </article>)}</div>}
    </section>
    )}
    {panel("reservas",<AllBookingsPanel hotels={hotels} onChanged={load}/>)}
    {panel("fotos",<HeroPhotosPanel/>)}
    {panel("gestores",
    <section className="rounded-3xl border bg-card p-5 shadow-soft sm:p-7">
      <p className="text-xs font-bold uppercase tracking-wider text-primary">Acesso e permissões</p><h2 className="mt-1 text-xl font-extrabold">Convidar gestor de hotel</h2>
      <p className="mt-1 text-sm text-muted-foreground">Indique o e-mail da pessoa. Se já tiver conta, passa a Gestor de Hotel de imediato; caso contrário o cargo é aplicado quando entrar no LUV CONECT com esse e-mail. Para dar um hotel a quem já tem conta, use "Atribuir hotel a um utilizador" no separador Hotéis.</p>
      <form onSubmit={inviteHotelAdmin} className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input type="email" required value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} placeholder="gestor@hotel.co.mz" aria-label="E-mail do gestor de hotel" className="h-11 w-full rounded-2xl border bg-background px-3 sm:max-w-sm" autoComplete="off"/>
        <Button type="submit" disabled={busy==="invite"}><MailPlus className="mr-2 size-4"/>{busy==="invite"?"A registar…":"Convidar"}</Button>
      </form>
      {pendingInvites.length>0&&<div className="mt-5 space-y-2">
        <h3 className="text-sm font-medium">Convites pendentes ({pendingInvites.length})</h3>
        {pendingInvites.map(i=><article key={i.email} className="flex items-center justify-between gap-3 rounded-2xl border p-3 text-sm">
          <div className="min-w-0"><p className="truncate font-medium">{i.email}</p><p className="text-xs text-muted-foreground">Convidado em {new Date(i.created_at).toLocaleDateString("pt-MZ")} · aguarda a primeira entrada</p></div>
          <Button size="icon" variant="ghost" aria-label={"Cancelar convite de "+i.email} disabled={busy==="invite:"+i.email} onClick={()=>void cancelInvite(i.email)}><X className="size-4"/></Button>
        </article>)}
      </div>}
      {acceptedInvites.length>0&&<p className="mt-4 text-xs text-muted-foreground">Convites já aceites: {acceptedInvites.length}.</p>}
    </section>
    )}
    {panel("utilizadores",<UsersPanel currentUserId={meId} onChanged={load} onAssignHotel={u=>setAssign({open:true,user:u})}/>)}
    <p className="text-xs text-muted-foreground">As alterações de cargo são validadas no Supabase. A interface não substitui as políticas de segurança da base de dados.</p>
    <AssignHotelDialog
      open={assign.open}
      onOpenChange={open=>setAssign(current=>({...current,open}))}
      hotels={hotels}
      initialHotelId={assign.hotelId}
      initialUser={assign.user}
      onDone={load}
    />
  </main>;
}
