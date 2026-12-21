import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { LocationPickerMap } from "@/components/LocationPickerMap";
import { AdminPageHeader } from "@/components/AdminPageHeader";
import { AdminSectionNav } from "@/components/AdminSectionNav";
import { Button } from "@/components/ui/button";
import { HotelBookingsPanel } from "@/components/HotelBookingsPanel";
import { HotelOperationsCalendar } from "@/components/HotelOperationsCalendar";
import { requireRole } from "@/lib/auth";
import { formatMZN } from "@/lib/format";
import { MOZAMBIQUE_PROVINCES } from "@/lib/provinces";
import { toast } from "sonner";
import { CalendarPlus, Eye, Image as ImageIcon, Loader2, Plus, Save, Trash2, X } from "lucide-react";

type Hotel = { id:string; name:string; province:string|null; city:string; address:string|null; description:string|null; image_url:string|null; latitude:number|null; longitude:number|null; owner_id:string|null; approved:boolean; paused:boolean; pay_at_hotel:boolean };
type Room = { id:string; hotel_id:string; name:string; price_per_night:number; capacity:number; amenities:string[]; images:string[]; description:string|null };
type Booking = { id:string; room_id:string|null; guest_name:string; guest_email:string; guest_phone:string|null; guest_whatsapp?:string|null; booking_for_other?:boolean; guest_first_name?:string|null; guest_last_name?:string|null; check_in:string; check_out:string; guests:number; total_amount:number; status:string };
type RoomBlock = { id:string; room_id:string; hotel_id:string; check_in:string; check_out:string; block_type:"offline_reservation"|"maintenance"|"other"; guest_name:string|null; notes:string|null; created_at:string };

export const Route = createFileRoute("/admin/hotel")({ beforeLoad: () => requireRole(["hotel_admin", "super_admin"]), component: HotelAdminPage });

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const IMAGE_URL_MARKER = "/object/public/hotel-images/";

async function uploadImage(file: File, userId: string) {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) throw new Error("Use imagens JPEG, PNG ou WebP.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Cada imagem deve ter no máximo 8 MB.");
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const path = userId + "/" + Date.now() + "-" + crypto.randomUUID() + "-" + safeName;
  const { error } = await supabase.storage.from("hotel-images").upload(path, file, { contentType:file.type, upsert:false });
  if (error) throw error;
  return supabase.storage.from("hotel-images").getPublicUrl(path).data.publicUrl;
}

// Apaga do bucket as fotos que já não são usadas (só as da pasta do próprio utilizador).
// É feito "ao melhor esforço": se falhar, a gravação do quarto não é afectada.
async function removeStoredImages(urls: string[], userId: string) {
  const paths = urls
    .map((url) => { const i = url.indexOf(IMAGE_URL_MARKER); return i >= 0 ? decodeURIComponent(url.slice(i + IMAGE_URL_MARKER.length)) : ""; })
    .filter((path) => path.startsWith(userId + "/"));
  if (paths.length) await supabase.storage.from("hotel-images").remove(paths).catch(() => undefined);
}

function HotelAdminPage() {
  const [userId,setUserId] = useState("");
  const [role,setRole] = useState("");
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [hotels,setHotels] = useState<Hotel[]>([]);
  const [hotelId,setHotelId] = useState("");
  const [rooms,setRooms] = useState<Room[]>([]);
  const [bookings,setBookings] = useState<Booking[]>([]);
  const [roomBlocks,setRoomBlocks] = useState<RoomBlock[]>([]);
  const [blockRoomId,setBlockRoomId] = useState("");
  const [blockCheckIn,setBlockCheckIn] = useState("");
  const [blockCheckOut,setBlockCheckOut] = useState("");
  const [blockType,setBlockType] = useState<RoomBlock["block_type"]>("offline_reservation");
  const [blockGuestName,setBlockGuestName] = useState("");
  const [blockNotes,setBlockNotes] = useState("");
  const [blockBusy,setBlockBusy] = useState(false);
  const [name,setName] = useState(""); const [province,setProvince] = useState(""); const [city,setCity] = useState("");
  const [address,setAddress] = useState(""); const [description,setDescription] = useState(""); const [imageUrl,setImageUrl] = useState("");
  const [payAtHotel,setPayAtHotel] = useState(true);
  const [lat,setLat] = useState("-25.9692"); const [lng,setLng] = useState("32.5732");
  const [mainPhoto,setMainPhoto] = useState<File|null>(null);
  const [mainPhotoPreview,setMainPhotoPreview] = useState<string|null>(null);
  const [roomId,setRoomId] = useState(""); const [roomName,setRoomName] = useState(""); const [price,setPrice] = useState("0");
  const [capacity,setCapacity] = useState("2"); const [amenities,setAmenities] = useState(""); const [roomDescription,setRoomDescription] = useState("");
  const [roomPhotos,setRoomPhotos] = useState<FileList|null>(null);
  const [roomPhotoPreviews,setRoomPhotoPreviews] = useState<string[]>([]);
  const [roomImages,setRoomImages] = useState<string[]>([]); const [removedImages,setRemovedImages] = useState<string[]>([]);

  const selectedHotel = useMemo(()=>hotels.find(h=>h.id===hotelId) ?? null,[hotels,hotelId]);

  async function loadHotelData(id:string) {
    if (!id) { setRooms([]); setBookings([]); setRoomBlocks([]); return; }
    const [r,b,rb] = await Promise.all([
      supabase.from("rooms").select("*").eq("hotel_id",id).order("created_at",{ascending:false}),
      supabase.from("bookings").select("*").eq("hotel_id",id).order("created_at",{ascending:false}),
      supabase.from("room_blocks").select("*").eq("hotel_id",id).order("check_in",{ascending:true}),
    ]);
    if (r.error) toast.error("Não foi possível carregar os quartos: "+r.error.message); else setRooms(r.data ?? []);
    if (rb.error) toast.error("Não foi possível carregar os bloqueios: "+rb.error.message); else setRoomBlocks((rb.data ?? []) as RoomBlock[]);
    if (b.error) {
      if (b.error.code === "42P01" || b.error.code === "PGRST205") setBookings([]);
      else toast.error("Não foi possível carregar as reservas: "+b.error.message);
    } else setBookings(b.data ?? []);
  }

  async function refreshHotels(uid:string, accountRole:string, preferredHotelId?:string) {
    // O filtro vem antes de .order(): depois de ordenar já não se pode filtrar no tipo do cliente.
    let query = supabase.from("hotels").select("*");
    if (accountRole !== "super_admin") query = query.eq("owner_id",uid);
    const {data,error} = await query.order("created_at",{ascending:false});
    if (error) throw error;
    const list = (data ?? []) as Hotel[];
    setHotels(list);
    const current = list.find(h=>h.id===(preferredHotelId ?? hotelId)) ?? list[0];
    if (current) { setHotelId(current.id); fillHotel(current); await loadHotelData(current.id); }
    else { setHotelId(""); setRooms([]); setBookings([]); setRoomBlocks([]); }
  }

  function fillHotel(h:Hotel) {
    setName(h.name ?? ""); setProvince(h.province ?? ""); setCity(h.city ?? "");
    setAddress(h.address ?? ""); setDescription(h.description ?? ""); setImageUrl(h.image_url ?? "");
    setPayAtHotel(h.pay_at_hotel !== false);
    setLat(String(h.latitude ?? -25.9692)); setLng(String(h.longitude ?? 32.5732));
  }

  function resetRoomForm() { setRoomId("");setRoomName("");setPrice("0");setCapacity("2");setAmenities("");setRoomDescription("");setRoomPhotos(null);setRoomImages([]);setRemovedImages([]); }

  function startNewHotel() {
    setHotelId(""); setRooms([]); setBookings([]); setRoomBlocks([]); setBlockRoomId(""); resetRoomForm();
    setName(""); setProvince(""); setCity(""); setAddress(""); setDescription(""); setImageUrl(""); setMainPhoto(null);
    setPayAtHotel(true);
    setLat("-25.9692"); setLng("32.5732");
  }

  useEffect(() => {
    if (!mainPhoto) {
      setMainPhotoPreview(null);
      return;
    }
    const previewUrl = URL.createObjectURL(mainPhoto);
    setMainPhotoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [mainPhoto]);

  useEffect(() => {
    const files = roomPhotos ? Array.from(roomPhotos) : [];
    const previews = files.map((file) => URL.createObjectURL(file));
    setRoomPhotoPreviews(previews);
    return () => previews.forEach((url) => URL.revokeObjectURL(url));
  }, [roomPhotos]);

  useEffect(()=>{
    let active=true;
    (async()=>{
      try {
        const {data:{session}}=await supabase.auth.getSession();
        if (!session?.user) { if(active) { setLoading(false); setRole("guest"); } return; }
        const {data:profile,error}=await supabase.from("profiles").select("role").eq("id",session.user.id).single();
        if (error) throw error;
        if (!active) return;
        setUserId(session.user.id); setRole(profile.role);
        if (!["hotel_admin","super_admin"].includes(profile.role)) { setLoading(false); return; }
        const requestedHotel = new URLSearchParams(window.location.search).get("hotel") ?? undefined;
        await refreshHotels(session.user.id,profile.role,requestedHotel);
      } catch(e) { toast.error(e instanceof Error?e.message:"Falha ao carregar o painel."); }
      finally { if(active) setLoading(false); }
    })();
    return ()=>{active=false;};
  },[]);

  async function saveHotel(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const previousPhoto = imageUrl;
    let uploadedPhoto: string | null = null;
    let savedToDatabase = false;
    try {
      let photo = imageUrl;
      if (mainPhoto) {
        uploadedPhoto = await uploadImage(mainPhoto,userId);
        photo = uploadedPhoto;
      }
      const payload = {
        name:name.trim(),
        province:province.trim(),
        city:city.trim(),
        address:address.trim(),
        description:description.trim(),
        image_url:photo || null,
        pay_at_hotel:payAtHotel,
        latitude:Number(lat),
        longitude:Number(lng),
        owner_id:selectedHotel ? selectedHotel.owner_id : userId,
      };
      if (!payload.name || !payload.city || !Number.isFinite(payload.latitude) || !Number.isFinite(payload.longitude)) {
        throw new Error("Preencha nome, cidade e coordenadas válidas.");
      }
      if (!(MOZAMBIQUE_PROVINCES as readonly string[]).includes(payload.province)) {
        throw new Error("Seleccione a província na lista.");
      }
      const request = hotelId
        ? await supabase.from("hotels").update(payload).eq("id",hotelId).select("*").single()
        : await supabase.from("hotels").insert({...payload,approved:false,paused:false}).select("*").single();
      if (request.error) throw request.error;
      savedToDatabase = true;
      const saved = request.data as Hotel;
      if (previousPhoto && previousPhoto !== saved.image_url) {
        await removeStoredImages([previousPhoto],userId);
      }
      setImageUrl(saved.image_url ?? "");
      setMainPhoto(null);
      await refreshHotels(userId,role,saved.id);
      setHotelId(saved.id);
      fillHotel(saved);
      toast.success("Dados do hotel guardados.");
    } catch(e) {
      if (uploadedPhoto && !savedToDatabase) await removeStoredImages([uploadedPhoto],userId);
      toast.error(e instanceof Error?e.message:"Não foi possível guardar o hotel.");
    } finally {
      setBusy(false);
    }
  }

  // Só o administrador geral aprova ou pausa hotéis (o gatilho da base de dados recusa qualquer outra conta).
  async function setHotelState(change:{approved?:boolean;paused?:boolean}) {
    if (!selectedHotel) return;
    setBusy(true);
    const {error} = await supabase.from("hotels").update(change).eq("id",selectedHotel.id);
    if (error) toast.error(error.message);
    else { await refreshHotels(userId,role,selectedHotel.id); toast.success("Estado do hotel actualizado."); }
    setBusy(false);
  }

  async function saveRoom(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if(!hotelId) {toast.error("Guarde primeiro os dados do hotel.");return;}
    setBusy(true);
    const uploaded:string[]=[];
    try {
      if(roomPhotos?.length) for(const file of Array.from(roomPhotos)) uploaded.push(await uploadImage(file,userId));
      const payload={hotel_id:hotelId,name:roomName.trim(),price_per_night:Number(price),capacity:Number(capacity),amenities:amenities.split(",").map(x=>x.trim()).filter(Boolean),description:roomDescription.trim(),images:[...roomImages,...uploaded]};
      if(!payload.name || !Number.isFinite(payload.price_per_night) || payload.price_per_night<0 || !Number.isInteger(payload.capacity) || payload.capacity<1) throw new Error("Verifique o nome, preço e capacidade do quarto.");
      const result=roomId ? await supabase.from("rooms").update(payload).eq("id",roomId) : await supabase.from("rooms").insert(payload);
      if(result.error) throw result.error;
      void removeStoredImages(removedImages,userId);
      await loadHotelData(hotelId); resetRoomForm();
      toast.success("Quarto guardado.");
    } catch(e) {
      // Se algo falhar depois do envio, não deixa fotos órfãs no bucket.
      void removeStoredImages(uploaded,userId);
      toast.error(e instanceof Error?e.message:"Não foi possível guardar o quarto.");
    }
    finally {setBusy(false);}
  }


  async function saveRoomBlock(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!blockRoomId || !blockCheckIn || !blockCheckOut || blockCheckOut <= blockCheckIn) {
      toast.error("Seleccione o quarto e indique datas válidas de entrada e saída.");
      return;
    }
    setBlockBusy(true);
    try {
      const { error } = await supabase.rpc("create_room_block", {
        p_room_id: blockRoomId, p_check_in: blockCheckIn, p_check_out: blockCheckOut,
        p_block_type: blockType, p_guest_name: blockGuestName.trim() || null,
        p_notes: blockNotes.trim() || null,
      });
      if (error) throw error;
      toast.success("Período bloqueado para este quarto.");
      setBlockRoomId(""); setBlockCheckIn(""); setBlockCheckOut("");
      setBlockType("offline_reservation"); setBlockGuestName(""); setBlockNotes("");
      await loadHotelData(hotelId);
    } catch(e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível bloquear este período.");
    } finally { setBlockBusy(false); }
  }

  async function removeRoomBlock(id:string) {
    if (!window.confirm("Remover este bloqueio? O quarto voltará a poder receber reservas nessas datas.")) return;
    setBlockBusy(true);
    try {
      const { error } = await supabase.rpc("delete_room_block", { p_block_id: id });
      if (error) throw error;
      toast.success("Bloqueio removido.");
      await loadHotelData(hotelId);
    } catch(e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível remover o bloqueio.");
    } finally { setBlockBusy(false); }
  }

  async function deleteRoom(id:string) {
    if(!window.confirm("Eliminar este quarto?")) return;
    const images=rooms.find(r=>r.id===id)?.images ?? [];
    const {error}=await supabase.from("rooms").delete().eq("id",id);
    if(error) toast.error(error.message); else {void removeStoredImages(images,userId);await loadHotelData(hotelId);toast.success("Quarto removido.");}
  }

  if(loading) return <div className="grid min-h-[50vh] place-items-center"><Loader2 className="animate-spin"/></div>;
  if(role==="guest") return <main className="mx-auto max-w-xl p-10 text-center"><h1 className="text-2xl font-semibold">Acesso reservado</h1><p className="mt-2 text-muted-foreground">Entre na sua conta para gerir um hotel.</p><Button asChild className="mt-5"><Link to="/auth">Entrar / Conta</Link></Button></main>;
  if(!["hotel_admin","super_admin"].includes(role)) return <main className="mx-auto max-w-xl p-10 text-center"><h1 className="text-2xl font-semibold">Sem permissão</h1><p className="mt-2 text-muted-foreground">Esta área está disponível para gestores de hotel e administradores gerais.</p></main>;

  return <main className="admin-panel mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
    <AdminPageHeader
      section="hotel"
      showGeneral={role==="super_admin"}
      eyebrow="LUV CONECT · Área reservada"
      title="Painel do Hotel"
      description="Actualize os dados da unidade, gere quartos e fotografias e acompanhe as reservas num único espaço."
    />
    <AdminSectionNav items={[
      { id: "overview", label: "Unidade seleccionada" },
      { id: "hotel-details", label: "Dados do hotel" },
      { id: "rooms", label: "Quartos e fotografias" },
      { id: "operations", label: "Ocupação" },
      { id: "bookings", label: "Reservas actuais" },
      { id: "booking-history", label: "Histórico de reservas" },
    ]} />
    {role==="super_admin" && <div className="rounded-xl border bg-muted/40 p-3 text-sm">Está a aceder como administrador geral. Pode seleccionar qualquer hotel para confirmar reservas, editar dados e quartos, e aprovar ou pausar a unidade. <Link to="/admin/geral" search={{aba:"reservas"}} className="font-semibold text-primary underline">Ver reservas de todos os hotéis</Link></div>}
    <div id="overview" className="scroll-mt-24 flex flex-wrap items-end gap-3 rounded-3xl border bg-card p-4 shadow-soft sm:p-5">
    {hotels.length>0 && <label className="block min-w-0 max-w-xl flex-1 text-sm font-medium">Hotel a gerir
      <select value={hotelId} onChange={async e=>{const id=e.target.value;setHotelId(id);setMainPhoto(null);resetRoomForm();const h=hotels.find(x=>x.id===id);if(h)fillHotel(h);await loadHotelData(id);}} className="mt-1 h-11 w-full rounded-2xl border bg-background px-3">
        {hotels.map(h=><option key={h.id} value={h.id}>{h.name} · {h.city}</option>)}
      </select>
    </label>}
    {hotelId && <Button asChild variant="outline" className="rounded-full"><Link to="/hotel/$id" params={{id:hotelId}} search={{}}><Eye className="mr-2 size-4"/>Pré-visualizar</Link></Button>}
    {hotelId && <Button type="button" variant="outline" className="rounded-full" onClick={startNewHotel}><Plus className="mr-2 size-4"/>Novo hotel</Button>}
    </div>
    <section id="hotel-details" className="scroll-mt-24 rounded-3xl border bg-card p-5 shadow-soft sm:p-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-wider text-primary">Informações principais</p><h2 className="mt-1 text-xl font-extrabold">{hotelId?"Editar hotel":"Cadastrar hotel"}</h2></div>
        <div className="flex flex-wrap items-center gap-2">
          {selectedHotel && <span className="rounded-full border bg-muted/50 px-3 py-1 text-xs font-semibold text-muted-foreground">{selectedHotel.approved?"Aprovado":"Pendente"} · {selectedHotel.paused?"Pausado":"Publicado"}</span>}
          {role==="super_admin" && selectedHotel && !selectedHotel.approved && <Button type="button" size="sm" className="rounded-full" disabled={busy} onClick={()=>void setHotelState({approved:true,paused:false})}>Aprovar hotel</Button>}
          {role==="super_admin" && selectedHotel && selectedHotel.approved && <Button type="button" size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={()=>void setHotelState({paused:!selectedHotel.paused})}>{selectedHotel.paused?"Reactivar hotel":"Pausar hotel"}</Button>}
        </div>
      </div>
      <form onSubmit={saveHotel} className="grid gap-4 md:grid-cols-2">
        <label className="text-sm font-medium">Nome do hotel<input required value={name} onChange={e=>setName(e.target.value)} className="mt-1 h-11 w-full rounded-2xl border bg-background px-3"/></label>
        <label className="text-sm font-medium">Província
          <select required value={province} onChange={e=>setProvince(e.target.value)} className="mt-1 h-11 w-full rounded-2xl border bg-background px-3">
            <option value="">Seleccione a província</option>
            {MOZAMBIQUE_PROVINCES.map(p=><option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Cidade / Distrito<input required value={city} onChange={e=>setCity(e.target.value)} className="mt-1 h-11 w-full rounded-2xl border bg-background px-3"/></label>
        <label className="text-sm font-medium">Endereço<input value={address} onChange={e=>setAddress(e.target.value)} className="mt-1 h-11 w-full rounded-2xl border bg-background px-3"/></label>
        <label className="text-sm font-medium md:col-span-2">Descrição<textarea value={description} onChange={e=>setDescription(e.target.value)} rows={3} className="mt-1 w-full rounded-2xl border bg-background p-3"/></label>
        
        <div className="space-y-3 rounded-2xl border bg-muted/20 p-4 md:col-span-2">
          <div>
            <p className="text-sm font-bold">Fotografia principal do hotel</p>
            <p className="mt-1 text-xs text-muted-foreground">JPEG, PNG ou WebP · máximo de 8 MB. A fotografia é apresentada nos resultados e na página do hotel.</p>
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {(mainPhotoPreview || imageUrl) ? (
              <img src={mainPhotoPreview ?? imageUrl} alt="Pré-visualização da fotografia principal" className="h-32 w-full rounded-2xl border object-cover sm:w-52" />
            ) : (
              <div className="grid h-32 w-full place-items-center rounded-2xl border border-dashed bg-card text-muted-foreground sm:w-52">
                <div className="text-center"><ImageIcon className="mx-auto size-7"/><span className="mt-1 block text-xs">Sem fotografia</span></div>
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-3">
              <label className="block text-sm font-medium">
                Carregar ou substituir fotografia
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setMainPhoto(e.target.files?.[0] ?? null)} className="mt-2 block w-full text-xs file:mr-3 file:rounded-full file:border-0 file:bg-primary file:px-4 file:py-2 file:text-xs file:font-semibold file:text-primary-foreground"/>
              </label>
              {mainPhoto && <p className="truncate text-xs text-primary">Nova imagem seleccionada: {mainPhoto.name}</p>}
              {imageUrl && !mainPhoto && (
                <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={()=>setImageUrl("")}>
                  <X className="mr-1.5 size-4"/>Remover fotografia actual
                </Button>
              )}
              {!imageUrl && !mainPhoto && <p className="text-xs text-muted-foreground">Ainda não foi carregada uma fotografia principal.</p>}
              {!imageUrl && mainPhoto && <p className="text-xs text-muted-foreground">A nova fotografia será guardada quando submeter o formulário.</p>}
              {imageUrl === "" && !mainPhoto && selectedHotel?.image_url && <p className="text-xs font-medium text-amber-700">A fotografia será removida quando guardar os dados.</p>}
            </div>
          </div>
        </div>
        <div className="space-y-3 md:col-span-2"><h3 className="font-medium">Localização exacta no mapa</h3><p className="text-xs text-muted-foreground">Clique no mapa ou arraste o marcador para definir as coordenadas do hotel.</p>
          <LocationPickerMap latitude={Number(lat)||-25.9692} longitude={Number(lng)||32.5732} onChange={(a,b)=>{setLat(a.toFixed(7));setLng(b.toFixed(7));}}/>
        </div>
        <label className="text-sm font-medium">Latitude<input type="number" step="any" required value={lat} onChange={e=>setLat(e.target.value)} className="mt-1 h-11 w-full rounded-2xl border bg-background px-3"/></label>
        <label className="text-sm font-medium">Longitude<input type="number" step="any" required value={lng} onChange={e=>setLng(e.target.value)} className="mt-1 h-11 w-full rounded-2xl border bg-background px-3"/></label>
        <label className="flex cursor-pointer items-center gap-3 rounded-2xl border bg-muted/20 p-4 text-sm md:col-span-2">
          <input type="checkbox" checked={payAtHotel} onChange={e=>setPayAtHotel(e.target.checked)} className="size-4 accent-primary"/>
          <span><strong className="block">Aceita pagamento no hotel</strong><span className="text-xs font-normal text-muted-foreground">Indique se o hóspede pode reservar e pagar directamente no estabelecimento.</span></span>
        </label>
        <div className="md:col-span-2"><Button disabled={busy} type="submit" className="h-11 rounded-full px-6"><Save className="mr-2 size-4"/>{busy?"A guardar…":"Guardar alterações do hotel"}</Button></div>
      </form>
    </section>
    <section id="rooms" className="scroll-mt-24 rounded-3xl border bg-card p-5 shadow-soft sm:p-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Inventário</p><h2 className="mt-1 text-xl font-extrabold">Quartos e fotografias</h2></div><span className="rounded-full border bg-muted/50 px-3 py-1.5 text-xs font-semibold text-muted-foreground">{rooms.length} quarto(s)</span></div>
      <div className="space-y-3">{rooms.map(room=><article key={room.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-3 sm:p-4">
        <div className="flex min-w-0 items-center gap-3">
          {room.images?.[0] ? <img src={room.images[0]} alt="" className="size-16 shrink-0 rounded-xl border object-cover"/> : <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"><ImageIcon className="size-6"/></span>}
          <div className="min-w-0"><h3 className="truncate font-bold">{room.name}</h3><p className="text-sm text-muted-foreground">{formatMZN(Number(room.price_per_night))}/noite · {room.capacity} pessoa(s)</p><p className="truncate text-xs text-muted-foreground">{room.amenities?.join(", ")}</p><p className="mt-1 text-[11px] text-muted-foreground">{room.images?.length ?? 0} fotografia(s)</p></div>
        </div>
        <div className="flex gap-2"><Button size="sm" variant="outline" className="rounded-full" onClick={()=>{setBlockRoomId(room.id);setBlockCheckIn("");setBlockCheckOut("");setBlockType("offline_reservation");setBlockGuestName("");setBlockNotes("");}}>Bloquear datas</Button><Button size="sm" variant="outline" className="rounded-full" onClick={()=>{setRoomId(room.id);setRoomName(room.name);setPrice(String(room.price_per_night));setCapacity(String(room.capacity));setAmenities(room.amenities?.join(", ")??"");setRoomDescription(room.description??"");setRoomImages(room.images ?? []);setRemovedImages([]);setRoomPhotos(null);}}>Editar</Button><Button size="icon" variant="destructive" className="rounded-full" onClick={()=>void deleteRoom(room.id)} aria-label="Eliminar quarto"><Trash2 className="size-4"/></Button></div>
      </article>)}</div>
      {blockRoomId && <form onSubmit={saveRoomBlock} className="mt-5 grid gap-3 rounded-2xl border border-primary/30 bg-primary/[0.03] p-4 md:grid-cols-2">
        <div className="md:col-span-2"><h3 className="font-semibold">Bloquear período do quarto</h3><p className="text-xs text-muted-foreground">O quarto fica indisponível da entrada até ao dia anterior à saída. Na data de saída, pode receber outra reserva. Os outros quartos continuam disponíveis.</p></div>
        <label className="text-sm font-medium">Quarto<select required value={blockRoomId} onChange={e=>setBlockRoomId(e.target.value)} className="mt-1 h-11 w-full rounded-xl border bg-background px-3">{rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label className="text-sm font-medium">Tipo<select value={blockType} onChange={e=>{const next=e.target.value as RoomBlock["block_type"];setBlockType(next);if(next!=="offline_reservation")setBlockGuestName("");}} className="mt-1 h-11 w-full rounded-xl border bg-background px-3"><option value="offline_reservation">Reserva feita no hotel</option><option value="maintenance">Manutenção / indisponível</option><option value="other">Outro motivo</option></select></label>
        <label className="text-sm font-medium">Data de entrada<input type="date" required value={blockCheckIn} onChange={e=>setBlockCheckIn(e.target.value)} className="mt-1 h-11 w-full rounded-xl border bg-background px-3"/></label>
        <label className="text-sm font-medium">Data de saída<input type="date" required min={blockCheckIn || undefined} value={blockCheckOut} onChange={e=>setBlockCheckOut(e.target.value)} className="mt-1 h-11 w-full rounded-xl border bg-background px-3"/></label>
        {blockType === "offline_reservation" && <label className="text-sm font-medium md:col-span-2">Nome do hóspede (opcional)<input value={blockGuestName} onChange={e=>setBlockGuestName(e.target.value)} maxLength={150} className="mt-1 h-11 w-full rounded-xl border bg-background px-3" placeholder="Nome para referência interna"/></label>}
        <label className="text-sm font-medium md:col-span-2">Descrição / observações (opcional)<textarea value={blockNotes} onChange={e=>setBlockNotes(e.target.value)} maxLength={1000} rows={2} className="mt-1 w-full rounded-xl border bg-background p-3" placeholder="Ex.: reserva presencial confirmada na recepção."/></label>
        <div className="flex flex-wrap gap-2 md:col-span-2"><Button type="submit" disabled={blockBusy} className="rounded-full"><CalendarPlus className="mr-2 size-4"/>{blockBusy?"A guardar…":"Confirmar bloqueio"}</Button><Button type="button" variant="outline" className="rounded-full" onClick={()=>setBlockRoomId("")}>Cancelar</Button></div>
      </form>}
      {roomBlocks.length > 0 && <div className="mt-5 space-y-2"><h3 className="font-semibold">Reservas presenciais e bloqueios registados</h3>{roomBlocks.map(block=><article key={block.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 p-3"><div className="min-w-0"><p className="font-semibold">{rooms.find(r=>r.id===block.room_id)?.name ?? "Quarto"} · {block.block_type === "offline_reservation" ? "Reserva feita no hotel" : block.block_type === "maintenance" ? "Manutenção" : "Outro bloqueio"}</p><p className="text-sm text-muted-foreground">{block.check_in} → {block.check_out}{block.guest_name ? " · "+block.guest_name : ""}</p>{block.notes && <p className="text-xs text-muted-foreground">{block.notes}</p>}</div><Button type="button" size="sm" variant="outline" disabled={blockBusy} onClick={()=>void removeRoomBlock(block.id)}>Remover bloqueio</Button></article>)}</div>}
      <form onSubmit={saveRoom} className="mt-6 grid gap-4 rounded-2xl border-t bg-muted/10 pt-6 md:grid-cols-2">
        <h3 className="font-semibold md:col-span-2">{roomId?"Editar quarto":"Adicionar quarto"}</h3>
        <label className="text-sm font-medium">Nome<input required value={roomName} onChange={e=>setRoomName(e.target.value)} className="mt-1 h-11 w-full rounded-2xl border bg-background px-3"/></label>
        <label className="text-sm font-medium">Preço por noite (MZN)<input type="number" min="0" step="0.01" required value={price} onChange={e=>setPrice(e.target.value)} className="mt-1 h-11 w-full rounded-2xl border bg-background px-3"/></label>
        <label className="text-sm font-medium">Capacidade<input type="number" min="1" step="1" required value={capacity} onChange={e=>setCapacity(e.target.value)} className="mt-1 h-11 w-full rounded-2xl border bg-background px-3"/></label>
        <label className="text-sm font-medium">Comodidades (separadas por vírgulas)<input value={amenities} onChange={e=>setAmenities(e.target.value)} placeholder="Wi-Fi, Ar condicionado, TV" className="mt-1 h-11 w-full rounded-2xl border bg-background px-3"/></label>
        <label className="text-sm font-medium md:col-span-2">Descrição<textarea value={roomDescription} onChange={e=>setRoomDescription(e.target.value)} rows={2} className="mt-1 w-full rounded-2xl border bg-background p-3"/></label>
        
        {roomImages.length>0 && <div className="md:col-span-2"><p className="text-sm font-medium">Fotos actuais</p><div className="mt-2 flex flex-wrap gap-3">{roomImages.map(url=><div key={url} className="relative"><img src={url} alt="Foto do quarto" loading="lazy" className="h-20 w-28 rounded-lg border object-cover"/><button type="button" aria-label="Remover foto" onClick={()=>{setRoomImages(list=>list.filter(x=>x!==url));setRemovedImages(list=>[...list,url]);}} className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-destructive text-destructive-foreground shadow"><X className="size-3.5"/></button></div>)}</div><p className="mt-1 text-xs text-muted-foreground">As fotos removidas só são apagadas quando guardar o quarto.</p></div>}
        <label className="text-sm font-medium md:col-span-2">Adicionar fotos (JPEG, PNG ou WebP, até 8 MB cada)<input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e=>setRoomPhotos(e.target.files)} className="mt-1 block w-full text-sm"/></label>
        {roomPhotoPreviews.length > 0 && (
          <div className="rounded-2xl border bg-card p-4 md:col-span-2">
            <p className="text-sm font-semibold">Pré-visualização das novas fotografias ({roomPhotoPreviews.length})</p>
            <div className="mt-3 flex flex-wrap gap-3">
              {roomPhotoPreviews.map((url,index)=>(
                <figure key={url} className="w-28 overflow-hidden rounded-xl border bg-muted/20">
                  <img src={url} alt={"Pré-visualização da nova fotografia "+(index+1)} className="h-20 w-full object-cover"/>
                  <figcaption className="px-2 py-1.5 text-center text-[11px] font-medium text-muted-foreground">Foto {index+1}</figcaption>
                </figure>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">As fotografias serão carregadas quando guardar o quarto.</p>
          </div>
        )}

        <div className="flex flex-wrap gap-2 md:col-span-2"><Button type="submit" disabled={busy||!hotelId} className="rounded-full"><Plus className="mr-2 size-4"/>Guardar quarto</Button>{roomId&&<Button type="button" variant="outline" className="rounded-full" onClick={resetRoomForm}>Cancelar edição</Button>}</div>
      </form>
    </section>
    {hotelId && <HotelOperationsCalendar rooms={rooms} bookings={bookings} roomBlocks={roomBlocks}/>}\n    <div id="bookings" className="scroll-mt-24">{hotelId && <HotelBookingsPanel mode="active" bookings={bookings} onChanged={()=>loadHotelData(hotelId)}/>}</div>
    <div id="booking-history" className="scroll-mt-24">{hotelId && <HotelBookingsPanel mode="history" bookings={bookings} onChanged={()=>loadHotelData(hotelId)}/>}</div>
    <p className="text-xs text-muted-foreground">A área de gestão permite actualizar os dados do hotel, administrar quartos, fotografias e períodos bloqueados. As reservas actuais e o histórico ficam separados para facilitar o acompanhamento diário.</p>
  </main>;
}
