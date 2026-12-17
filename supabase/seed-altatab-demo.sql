-- Seed: AltaTab Demo (synthetic showcase venue — not a real restaurant)
-- Paste into Supabase → SQL Editor → Run
-- Guest menu: /menu/altatab-demo/table/1
-- Admin owner email: demo@altatab.com (create matching Auth user manually)

delete from public.restaurants
where slug = 'altatab-demo'
   or name = 'AltaTab Demo';

with new_restaurant as (
  insert into public.restaurants (
    name,
    slug,
    logo,
    logo_url,
    primary_color,
    secondary_color,
    bg_color,
    font,
    manager_email
  )
  values (
    'AltaTab Demo',
    'altatab-demo',
    'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=800&q=80',
    '#6d0808',
    '#757d6f',
    '#eeead7',
    'noto-sans-georgian',
    'demo@altatab.com'
  )
  returning id
),
new_tables as (
  insert into public.tables (restaurant_id, table_number)
  select
    new_restaurant.id,
    table_number
  from new_restaurant
  cross join (
    values
      ('1'),
      ('2')
  ) as t(table_number)
  returning id
),
new_staff as (
  insert into public.restaurant_staff (restaurant_id, email, role)
  select
    new_restaurant.id,
    'demo@altatab.com',
    'owner'
  from new_restaurant
  returning id
),
new_categories as (
  insert into public.categories (restaurant_id, name, name_en, name_ru, order_index)
  select
    new_restaurant.id,
    c.name,
    c.name_en,
    c.name_ru,
    c.order_index
  from new_restaurant
  cross join (
    values
      ('წინაკერძები', 'Starters', 'Закуски', 0),
      ('ძირითადი', 'Mains', 'Основные', 1),
      ('სასმელები', 'Drinks', 'Напитки', 2)
  ) as c(name, name_en, name_ru, order_index)
  returning id, name
),
new_dishes as (
  insert into public.dishes (
    restaurant_id,
    category_id,
    name,
    description,
    name_en,
    description_en,
    name_ru,
    description_ru,
    price,
    margin_score,
    image_url,
    allergens,
    is_available
  )
  select
    (select id from new_restaurant),
    c.id,
    d.name,
    d.description,
    d.name_en,
    d.description_en,
    d.name_ru,
    d.description_ru,
    d.price,
    d.margin_score,
    d.image_url,
    d.allergens,
    true
  from new_categories as c
  join (
    values
      (
        'წინაკერძები',
        'ციტრუსის სალათი',
        'დემო სალათი — ფოთლები, ციტრუსი და მსუბუქი ვინეგრეტი. ვიზუალური ნიმუში.',
        'Citrus Demo Salad',
        'Leafy greens, citrus segments, and a light vinaigrette. Sample dish for the guest menu.',
        'Цитрусовый демо-салат',
        'Зелень, цитрус и лёгкий винегрет. Демо-блюдо для витрины.',
        9.50,
        8,
        'https://images.unsplash.com/photo-1512621776951-a57141f12e6d?auto=format&fit=crop&w=1200&q=80',
        array[]::text[]
      ),
      (
        'წინაკერძები',
        'სახლის სუპი',
        'თბილი დემო სუპი — სეზონური ბოსტნეული. მხოლოდ ვიზუალური მაგალითი.',
        'House Sample Soup',
        'Warm seasonal vegetable broth. Placeholder dish for the demo kitchen.',
        'Домашний демо-суп',
        'Тёплый овощной бульон. Демонстрационное блюдо.',
        8.00,
        9,
        'https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=1200&q=80',
        array[]::text[]
      ),
      (
        'ძირითადი',
        'შემწვარი ნიმუში',
        'დემო ძირითადი კერძი — შემწვარი პროტეინი და გარნირი. არ არის რეალური მენიუ.',
        'Roasted Sample Plate',
        'Roasted protein with seasonal sides. Synthetic demo entrée — not a real venue dish.',
        'Жареное демо-блюдо',
        'Жареный белок с гарниром. Синтетическое демо-блюдо.',
        22.00,
        7,
        'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1200&q=80',
        array[]::text[]
      ),
      (
        'ძირითადი',
        'პასტა დემო',
        'კრემოვანი დემო პასტა — ვიზუალური მაგალითი სტუმრის მენიუსთვის.',
        'Creamy Demo Pasta',
        'Creamy pasta plate used only to showcase menu cards and ordering flow.',
        'Кремовая демо-паста',
        'Кремовая паста для демонстрации карточек меню.',
        16.50,
        8,
        'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?auto=format&fit=crop&w=1200&q=80',
        array['gluten', 'dairy']::text[]
      ),
      (
        'ძირითადი',
        'ბოსტნეულის თეფში',
        'გრილზე შემწვარი ბოსტნეული — დემო ვეგეტარიანული ვარიანტი.',
        'Garden Grill Plate',
        'Grilled vegetables on a warm plate. Vegetarian-looking demo option.',
        'Овощная демо-тарелка',
        'Овощи-гриль для демо вегетарианского выбора.',
        14.00,
        9,
        'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=1200&q=80',
        array[]::text[]
      ),
      (
        'სასმელები',
        'დემო წითელი',
        'შუშა დემო წითელი ღვინო — ვიზუალური ნიმუში სასმელების კატეგორიისთვის.',
        'Demo Red Pour',
        'A glass of red wine used as a drinks-category visual sample.',
        'Демо красное',
        'Бокал красного вина для демо раздела напитков.',
        10.00,
        10,
        'https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?auto=format&fit=crop&w=1200&q=80',
        array['sulfites']::text[]
      ),
      (
        'სასმელები',
        'ცქრიალა ლიმონათი',
        'გაზირებული დემო ლიმონათი — ულკოჰოლო მაგალითი.',
        'Sparkling Demo Lemonade',
        'Sparkling lemonade placeholder for non-alcoholic drinks.',
        'Газированный демо-лимонад',
        'Газированный лимонад для демо безалкогольных напитков.',
        4.50,
        11,
        'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=1200&q=80',
        array[]::text[]
      ),
      (
        'სასმელები',
        'ესპრესო დემო',
        'მოკლე ესპრესო — დემო სასმელი მენიუს ბოლოს.',
        'Demo Espresso',
        'Short espresso shot as a closing drinks sample.',
        'Демо эспрессо',
        'Короткий эспрессо для демо меню.',
        3.50,
        12,
        'https://images.unsplash.com/photo-1514432324607-a09d9b4a3a74?auto=format&fit=crop&w=1200&q=80',
        array[]::text[]
      )
  ) as d(
    category_name,
    name,
    description,
    name_en,
    description_en,
    name_ru,
    description_ru,
    price,
    margin_score,
    image_url,
    allergens
  )
    on c.name = d.category_name
  returning id
)
select
  new_restaurant.id as restaurant_id,
  'Guest: /menu/altatab-demo/table/1' as guest_demo_url,
  'Admin owner: demo@altatab.com' as admin_owner_email
from new_restaurant;
