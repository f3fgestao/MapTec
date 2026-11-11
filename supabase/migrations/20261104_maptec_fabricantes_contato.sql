-- Fabricantes: representante (empresa que representa), contato, celular, endereço e cidade.
-- E-mail, telefones e uf_sede já existiam.
alter table public.maptec_fabricantes
  add column if not exists representante text,
  add column if not exists contato_nome text,
  add column if not exists celular text,
  add column if not exists endereco text,
  add column if not exists cidade text;
update public.maptec_fabricantes set representante='Salvador Energia', contato_nome='Flávia', celular='(62) 99956-0327' where segmento='transformadores' and nome='Romagnole';
