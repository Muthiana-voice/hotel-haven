import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { UsersPanel } from "@/components/UsersPanel";
import { HeroPhotosPanel } from "@/components/HeroPhotosPanel";
import { AdminPageHeader } from "@/components/AdminPageHeader";
import { AdminSectionNav } from "@/components/AdminSectionNav";
import { requireRole } from "@/lib/auth";
import { toast } from "sonner";
import { Loader2, ShieldCheck, Building2, BedDouble, Users, Trash2, MailPlus, X, PencilLine } from "lucide-react";

type Hotel={id:string;name:string;city:string;province:string|null;approved:boolean;paused:boolean;image_url:string|null};
type Role="cliente"|"hotel_admin"|"super_admin";
type Invite={email:string;role:"hotel_admin";created_at:string;accepted_at:string|null};

const ROLE_LABEL:Record<Role,string>={cliente:"Cliente",hotel_admin:"Gestor de Hotel",super_admin:"Administrador Geral"};

export const Route=createFileRoute("/admin/geral")({beforeLoad:()=>requireRole(["super_admin"]),component:GeneralAdminPage});

function GeneralAdminPage(){
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState("");
  const [allowed,setAllowed]=useState(false);
  const [hotels,setHotels]=useState<Hotel[]>([]);
  const [profileCount,setProfileCount]=useState(0);
  const [invites,setInvites]=useState<Invite[]>([]);
  const [inviteEmail,setInviteEmail]=useState("");
  const [roomCount,setRoomCount]=useState(0);
  const [meId,setMeId]=useState("");

  async function load(){
    const [h,p,r,i]=await Promise.all([
      supabase.from("hotels").select("id,name,city,province,approved,paused,image_url").order("created_at",{ascending:false}),
      supabase.from("profiles").select("id",{count:"exact",head:true}),
      supabase.from("rooms").select("id",{count:"exact",head:true}),
      supabase.from("role_invites").select("email,role,created_at,accepted_at").order("created_at",{ascending:false}),
    ]);
    if(h.error) throw h.error;if(p.error) throw p.error;if(r.error) throw r.error;if(i.error) throw i.error;
    setHotels(h.data??[]);
    setProfileCount(p.count??0);
    setRoomCount(r.count??0);
    setInvites((i.data??[]).map(x=>({...x,role:"hotel_admin" as const})));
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

  return <main className="admin-panel mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
    <AdminPageHeader
      section="general"
      showGeneral
      eyebrow="LUV CONECT · Controlo da plataforma"
      title="Administração Geral"
      description="Aprove hotéis, acompanhe a actividade da plataforma e administre utilizadores e permissões num só lugar."
    />
    <AdminSectionNav items={[
      { id: "overview", label: "Visão geral" },
      { id: "hotels", label: "Hotéis" },
      { id: "hero", label: "Fotos de destaque" },
      { id: "invites", label: "Gestores e convites" },
      { id: "users", label: "Utilizadores" },
    ]} />
    <section id="overview" className="scroll-mt-24 grid grid-cols-1 gap-3 sm:grid-cols-3">
      <article className="rounded-3xl border bg-card p-5 shadow-soft"><span className="grid size-10 place-items-center rounded-2xl bg-primary/10 text-primary"><Building2 className="size-5"/></span><p className="mt-4 text-3xl font-extrabold">{hotels.length}</p><p className="text-sm text-muted-foreground">Hotéis registados</p></article>
      <article className="rounded-3xl border bg-card p-5 shadow-soft"><span className="grid size-10 place-items-center rounded-2xl bg-violet-soft text-violet-ink"><BedDouble className="size-5"/></span><p className="mt-4 text-3xl font-extrabold">{roomCount}</p><p className="text-sm text-muted-foreground">Quartos registados</p></article>
      <article className="rounded-3xl border bg-card p-5 shadow-soft"><span className="grid size-10 place-items-center rounded-2xl bg-success-soft text-success-ink"><Users className="size-5"/></span><p className="mt-4 text-3xl font-extrabold">{profileCount}</p><p className="text-sm text-muted-foreground">Utilizadores registados</p></article>
    </section>
    <section id="hotels" className="scroll-mt-24 rounded-3xl border bg-card p-5 shadow-soft sm:p-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-wider text-primary">Inventário</p><h2 className="mt-1 text-xl font-extrabold">Gestão de hotéis</h2></div>
        <span className="rounded-full border bg-muted/50 px-3 py-1.5 text-xs font-semibold text-muted-foreground">{hotels.filter(h=>!h.approved).length} pendente(s)</span>
      </div>
      {hotels.length===0?<p className="text-sm text-muted-foreground">Ainda não existem hotéis.</p>:<div className="space-y-3">{hotels.map(h=><article key={h.id} className="rounded-2xl border p-3 transition hover:border-primary/30 sm:p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            {h.image_url ? <img src={h.image_url} alt="" className="size-16 shrink-0 rounded-xl border object-cover sm:size-20"/> : <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground sm:size-20"><Building2 className="size-6"/></span>}
            <div className="min-w-0"><h3 className="truncate font-bold">{h.name}</h3><p className="text-sm text-muted-foreground">{[h.province,h.city].filter(Boolean).join(" · ")}</p><p className="mt-1 text-xs text-muted-foreground">{h.approved?"Aprovado":"A aguardar aprovação"} · {h.paused?"Pausado":"Publicado"}</p></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline" className="rounded-full"><a href={"/admin/hotel?hotel="+encodeURIComponent(h.id)}><PencilLine className="mr-1.5 size-4"/>Editar dados</a></Button>
            {!h.approved&&<Button size="sm" className="rounded-full" disabled={busy===h.id} onClick={()=>void setHotelState(h,{approved:true,paused:false})}>Aprovar</Button>}
            {h.approved&&<Button size="sm" variant="outline" className="rounded-full" disabled={busy===h.id} onClick={()=>void setHotelState(h,{paused:!h.paused})}>{h.paused?"Reactivar":"Pausar"}</Button>}
            <Button size="icon" variant="destructive" className="rounded-full" aria-label="Eliminar hotel" disabled={busy===h.id} onClick={()=>void deleteHotel(h)}><Trash2 className="size-4"/></Button>
          </div>
        </div>
      </article>)}</div>}
    </section>
    <HeroPhotosPanel id="hero"/>
    <section id="invites" className="scroll-mt-24 rounded-3xl border bg-card p-5 shadow-soft sm:p-7">
      <p className="text-xs font-bold uppercase tracking-wider text-primary">Acesso e permissões</p><h2 className="mt-1 text-xl font-extrabold">Convidar gestor de hotel</h2>
      <p className="mt-1 text-sm text-muted-foreground">Indique o e-mail da pessoa. Se já tiver conta, passa a Gestor de Hotel de imediato; caso contrário o cargo é aplicado quando entrar no LUV CONECT com esse e-mail.</p>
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
    <UsersPanel id="users" currentUserId={meId} onChanged={load}/>
    <p className="text-xs text-muted-foreground">As alterações de cargo são validadas no Supabase. A interface não substitui as políticas de segurança da base de dados.</p>
  </main>;
}
