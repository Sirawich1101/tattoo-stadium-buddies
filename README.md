# หาเพื่อนไป TATTOO STADIUM (Fan-made Web App)

เว็บแอปแฟนเมดแบบ Mobile-first สำหรับหาเพื่อนไปคอนเสิร์ต **"กาลครั้ง 6 TATTOO STADIUM"** วันเสาร์ที่ 19 ธันวาคม 2569 ณ ราชมังคลากีฬาสถาน แยกห้องแชทชัดเจนระหว่าง **ห้องโซนใหญ่ (11 โซนหลัก)** และ **ห้องโซนย่อย (ครบทั้ง 115 บล็อก)**

> **หมายเหตุ:** เว็บไซต์นี้เป็นโปรเจกต์แฟนเมด ไม่ใช่เว็บไซต์ทางการของวง ค่าย หรือผู้จัดงาน ไม่มีการเก็บชื่อจริงหรือข้อมูลส่วนตัว และไม่อนุญาตให้ซื้อ-ขายบัตรผ่านระบบทุกกรณี

---

## ฟีเจอร์หลัก
- **ผังราชมังคลากีฬาสถานแบบ SVG โต้ตอบได้ (Interactive Map):** รองรับการบีบนิ้วซูม (Pinch-to-zoom), ลากเลื่อน, กดเลือกบล็อกโดยตรง และแสดงจำนวนคนออนไลน์/ข้อความแบบเรียลไทม์บน 11 โซนหลักผ่าน RPC `get_zone_message_counts`
- **Quick Search & Tier Filter:** พิมพ์ค้นหาบล็อก เช่น `W2H`, `B`, `E1C` หรือกรองตามราคาบัตรแล้วกดเข้าห้องได้ทันที
- **แยกห้องแชทโซนใหญ่และโซนย่อยชัดเจน:** เลือกคุยในห้องรวมโซนใหญ่ (เช่น `W2`, ลิงก์ `/?zone=W2`) หรือเข้าห้องแชทเฉพาะบล็อกย่อย (เช่น `W2J`, ลิงก์ `/?zone=W2&block=W2J`) โดยแยกประวัติแชทและยอดคนออนไลน์ออกจากกันอย่างชัดเจน พร้อมตัวสลับห้องและนับจำนวนข้อความรายห้องผ่าน RPC `get_zone_room_counts`
- **ไม่ต้องล็อกอิน ไม่เก็บชื่อจริง (No-Login):** สุ่มชื่อเล่นชาวนัวและสีอวาตาร์อัตโนมัติ (บันทึกเฉพาะในเบราว์เซอร์) พร้อมหน้าแจ้งกติกา 4 ข้อก่อนเข้าใช้งาน
- **ระบบความปลอดภัยทั้งฝั่งหน้าเว็บและฐานข้อมูล:** แบนเนอร์เตือนมิจฉาชีพปักหมุด, บล็อกลิงก์/โดเมน/เบอร์โทร/เลขบัญชีทั้งในข้อความและชื่อเล่น (แต่พิมพ์ `IG: @...` หรือ `LINE ID` ได้), จำกัดความถี่ส่งข้อความและกันสแปมบนเซิร์ฟเวอร์ (คูลดาวน์ 3.5–4 วินาที, สูงสุด 12 ข้อความ/2 นาที, กันข้อความซ้ำ 60 วินาที), ปุ่มรายงานข้อความ (ซ่อนอัตโนมัติเมื่อครบ 3 รายงาน และกันรายงานตัวเอง) และหน้าแอดมิน `/admin` ที่ตรวจรหัสผ่านแบบ bcrypt บนเซิร์ฟเวอร์พร้อมล็อกชั่วคราวเมื่อกรอกผิดครบ 5 ครั้ง
- **ลบประวัติแชทอัตโนมัติหลังจบคอนเสิร์ต:** ปิดการอ่านและส่งข้อความหลัง **20 ธันวาคม 2569 (23:59 น.)** และรองรับการลบข้อมูลถาวรด้วย `pg_cron`

---

## ขั้นตอนที่ 1: ตั้งค่าฐานข้อมูล Supabase

1. สร้างโปรเจกต์ใหม่ที่ [Supabase](https://supabase.com/) (Free tier ใช้งานได้)
2. เข้าไปที่เมนู **SQL Editor** -> กด **New query**
3. คัดลอกโค้ดทั้งหมดจากไฟล์ [`supabase/schema.sql`](./supabase/schema.sql) มาวางแล้วกด **Run** เพื่อสร้างตาราง `messages`, `message_reports`, `app_settings`, `admin_auth_attempts`, Indexes, Triggers ป้องกันสแปม/จำกัดอัตราการส่ง, RLS Policies, `get_zone_message_counts` / `get_zone_room_counts` RPCs, Admin RPCs และเปิดใช้งาน Supabase Realtime
4. **สำคัญมาก — ตั้งรหัสผ่านแอดมินแบบเข้ารหัส (bcrypt) ในฐานข้อมูลเท่านั้น:**
   รหัสผ่านแอดมินจะไม่ถูกเก็บใน `.env` หรือฝังในโค้ดฝั่งเบราว์เซอร์เด็ดขาด ให้รันคำสั่งด้านล่างใน **SQL Editor** โดยเปลี่ยน `'YOUR_STRONG_PASSCODE'` เป็นรหัสผ่านของคุณเอง:
   ```sql
   INSERT INTO public.app_settings (key, value)
   VALUES (
     'admin_passcode',
     extensions.crypt('YOUR_STRONG_PASSCODE', extensions.gen_salt('bf', 10))
   )
   ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
   ```
   *(หมายเหตุ: บน PostgreSQL ทั่วไปที่ติดตั้ง `pgcrypto` ใน schema `public` สามารถใช้ `crypt(...)` และ `gen_salt('bf', 10)` ได้โดยตรง)*
   - เมื่อเข้าหน้า `/admin` ระบบจะส่งรหัสผ่านไปตรวจสอบกับ `public.app_settings` บนเซิร์ฟเวอร์ผ่าน RPC (`admin_list_messages` / `admin_set_message_hidden`) โดยตรง พร้อมระบบล็อกชั่วคราว 5 นาทีหากกรอกผิดเกิน 5 ครั้ง
5. **(แนะนำ) ตั้งเวลาลบข้อมูลอัตโนมัติหลัง 20 ธ.ค. 2569:**
   - ไปที่ **Database -> Extensions** แล้วเปิดใช้งาน `pg_cron`
   - รันคำสั่งใน SQL Editor:
     ```sql
     SELECT cron.schedule(
       'purge-tattoo-stadium-chats-after-dec20-2026',
       '0 17 20 12 *',
       $$SELECT public.cleanup_expired_concert_chats();$$
     );
     ```
   - ถึงแม้ไม่ได้เปิด `pg_cron` นโยบาย RLS และ Trigger บนฐานข้อมูลจะหยุดการอ่าน/เขียนแชทโดยอัตโนมัติทันทีที่ถึงวันที่ 20 ธ.ค. 2569 เวลา 23:59 น. และสามารถรันคำสั่งลบข้อมูลด้วยตัวเองได้:
     ```sql
     TRUNCATE TABLE public.message_reports, public.messages, public.admin_auth_attempts RESTART IDENTITY;
     ```

---

## ขั้นตอนที่ 2: ตั้งค่า Environment Variables และรันบนเครื่อง

1. คัดลอกไฟล์ `.env.example` เป็น `.env`:
   ```bash
   cp .env.example .env
   ```
2. ไปที่หน้า Supabase -> **Project Settings -> API** แล้วนำค่า 2 ตัวนี้มาใส่ใน `.env`:
   ```env
   VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```
   *(ไม่ต้องตั้งค่าและห้ามใส่รหัสผ่านแอดมินเป็น `VITE_*` ใน `.env` เพื่อไม่ให้หลุดไปในไฟล์ JavaScript ฝั่งผู้ใช้)*
3. ติดตั้งแพ็กเกจและรันทดสอบบนเครื่อง:
   ```bash
   npm install
   npm run dev
   ```
4. เปิดเบราว์เซอร์ไปที่ `http://localhost:5173`
   - หากยังไม่ได้ตั้งค่า `.env` แอปจะทำงานใน **Preview Mode** (เก็บแชทตัวอย่างในเบราว์เซอร์ของเครื่องนั้นเท่านั้น) เพื่อให้ทดลองใช้งานผังสนามและหน้าแชทได้ทันที
   - หน้าผู้ดูแลระบบเข้าผ่าน `/admin`:
     - **โหมดเชื่อมต่อ Supabase (Production):** กรอกรหัสผ่านที่ตั้งไว้ใน `public.app_settings` (ตรวจสอบตรงผ่าน Supabase RPC)
     - **โหมด Preview (ไม่ได้ตั้ง `.env`):** ใช้รหัสผ่าน `demo-admin` เพื่อทดลองหน้าจัดการข้อความตัวอย่าง

---

## ขั้นตอนที่ 3: นำขึ้นออนไลน์ (Deploy)

โปรเจกต์ได้ตั้งค่า SPA Routing และ Security Headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` และ `X-Robots-Tag: noindex, nofollow` สำหรับ `/admin`) ไว้เรียบร้อยแล้วใน `vercel.json`, `public/_redirects` และ `public/_headers`

### วิธี A: Deploy บน Vercel
1. อัปโหลดโค้ดขึ้น GitHub Repository
2. เข้า [Vercel](https://vercel.com/) -> **Add New Project** -> เลือก Repository ของคุณ
3. ตรวจสอบค่า Build Settings (Vercel ตรวจจับ Vite ให้อัตโนมัติ):
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. เพิ่ม **Environment Variables** เพียง 2 ตัว: `VITE_SUPABASE_URL` และ `VITE_SUPABASE_ANON_KEY`
5. กด **Deploy**

### วิธี B: Deploy บน Cloudflare Pages
1. อัปโหลดโค้ดขึ้น GitHub Repository
2. เข้า [Cloudflare Dashboard](https://dash.cloudflare.com/) -> **Workers & Pages -> Create -> Pages -> Connect to Git**
3. ตั้งค่า Build:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. เพิ่ม **Environment Variables** เพียง 2 ตัว: `VITE_SUPABASE_URL` และ `VITE_SUPABASE_ANON_KEY`
5. กด **Save and Deploy** (ไฟล์ `public/_redirects` และ `public/_headers` จะจัดการเส้นทาง SPA และ Security Headers ให้อัตโนมัติ)

---

## Tech Stack
- **Frontend:** React 18, TypeScript, Vite (with vendor chunk splitting), Tailwind CSS, Lucide React
- **Interactive Map:** `react-zoom-pan-pinch` + Custom Mathematical SVG
- **Backend / Realtime:** Supabase PostgreSQL, `pgcrypto` (bcrypt), Row Level Security (RLS), Server-side Rate-Limit & Anti-Spam Triggers, Realtime `postgres_changes` & Realtime Presence
