-- Datos de ejemplo (los mismos del modo demo). Reemplázalos desde el panel.
insert into public.cabins (id, slug, name, location, short_description, description, max_guests, included_guests, bedrooms, beds, bathrooms, base_price, weekend_price, extra_guest_fee, cleaning_fee, min_nights, amenities, latitude, longitude, house_rules, sort_order) values
('00000000-0000-4000-8000-000000000001', 'cabana-bosque-avandaro', 'Cabaña Bosque Avándaro', 'Valle de Bravo, Edo. Méx.',
 'Chimenea, terraza entre pinos y a 10 min de la presa.',
 'Cabaña de madera rodeada de pinos en Avándaro. Ideal para parejas o familias que quieren desconectarse: chimenea de leña, terraza con asador y vista al bosque. A 10 minutos del centro de Valle de Bravo y del embarcadero.',
 6, 4, 2, 3, 2, 2400, 3200, 350, 450, 1,
 array['Chimenea','Wi-Fi','Asador','Estacionamiento','Cocina equipada','Pet friendly','Agua caliente'], 19.1666, -100.1333,
 'No fiestas ni música alta después de las 22:00. Mascotas bienvenidas con aviso previo.', 1),
('00000000-0000-4000-8000-000000000002', 'cabana-mirador-malinalco', 'Cabaña Mirador Malinalco', 'Malinalco, Edo. Méx.',
 'Jacuzzi al aire libre con vista a los cerros.',
 'Cabaña para parejas con jacuzzi exterior, hamacas y una vista espectacular a los cerros de Malinalco. A 5 minutos del Pueblo Mágico y de la zona arqueológica.',
 2, 2, 1, 1, 1, 2100, 2800, 0, 300, 1,
 array['Jacuzzi','Wi-Fi','Hamacas','Cafetera','Estacionamiento'], 18.9486, -99.4945,
 'Sólo adultos. No se permite fumar dentro de la cabaña.', 2),
('00000000-0000-4000-8000-000000000003', 'cabana-familiar-la-marquesa', 'Cabaña Familiar La Marquesa', 'Ocoyoacac, Edo. Méx.',
 'Para grupos grandes, a 40 min de Santa Fe.',
 'Amplia cabaña para grupos y familias en La Marquesa, a sólo 40 minutos de Santa Fe. Fogatero, área de juegos y caballos y cuatrimotos a unos minutos.',
 10, 6, 4, 6, 2.5, 3500, 4500, 300, 600, 1,
 array['Chimenea','Fogatero','Asador','Wi-Fi','Estacionamiento para 4 autos','Área de juegos'], 19.3036, -99.3743,
 'Silencio después de las 23:00. Fogatas sólo en el fogatero.', 3),
('00000000-0000-4000-8000-000000000004', 'cabana-ajusco', 'Cabaña Ajusco', 'Tlalpan, CDMX',
 'Bosque sin salir de la ciudad. Ideal para home office.',
 'Escápate al bosque sin salir de la CDMX. Cabaña acogedora en las faldas del Ajusco, con internet de fibra para trabajar y senderos para caminar o andar en bici.',
 4, 2, 1, 2, 1, 1600, 2100, 250, 250, 1,
 array['Wi-Fi de fibra','Escritorio','Chimenea','Estacionamiento','Pet friendly'], 19.2167, -99.2581,
 'Mascotas bienvenidas. No fiestas.', 4)
on conflict (id) do nothing;

insert into public.seasonal_rates (cabin_id, name, start_date, end_date, nightly_price, min_nights) values
('00000000-0000-4000-8000-000000000001', 'Navidad y Año Nuevo', '2026-12-20', '2027-01-03', 3900, 2),
('00000000-0000-4000-8000-000000000003', 'Navidad y Año Nuevo', '2026-12-20', '2027-01-03', 5200, 2);
