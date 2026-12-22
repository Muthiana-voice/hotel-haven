update public.hotels set province = 'Maputo Cidade' where province = 'MAPUTO';

alter table public.hotels
add constraint hotels_province_check
check (province is null or province in (
  'Cabo Delgado','Gaza','Inhambane','Manica','Maputo Cidade',
  'Maputo Província','Nampula','Niassa','Sofala','Tete','Zambézia'
));