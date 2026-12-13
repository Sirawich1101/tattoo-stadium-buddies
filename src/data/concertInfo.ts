export type ConcertInfoTabId = 'agenda' | 'venue-map' | 'ticket-guide';

export interface ConcertInfoSlide {
  id: string;
  src: string;
  title: string;
  shortLabel?: string;
  group?: 'online' | 'offline';
  alt: string;
}

export interface ConcertInfoSection {
  id: ConcertInfoTabId;
  label: string;
  shortLabel: string;
  sourceLabel: string;
  sourceUrl?: string;
  slides: ConcertInfoSlide[];
}

export const TICKET_GUIDE_SOURCE_URL = 'https://www.facebook.com/share/p/1EvSEWRW6L/';

export const CONCERT_INFO_SECTIONS: ConcertInfoSection[] = [
  {
    id: 'agenda',
    label: 'กำหนดการ',
    shortLabel: 'กำหนดการ',
    sourceLabel: 'กำหนดการงาน กาลครั้ง 6 TATTOO STADIUM (19 ธ.ค. 2569)',
    slides: [
      {
        id: 'agenda-main',
        src: '/concert-info/agenda.jpg',
        title: 'กำหนดการงาน (12:00 ลงทะเบียน / 16:30 เปิดประตู / 19:00 เริ่มการแสดง)',
        alt: 'กำหนดการคอนเสิร์ต กาลครั้ง 6 TATTOO STADIUM วันเสาร์ที่ 19 ธันวาคม 2569 ราชมังคลากีฬาสถาน: 12:00 เปิดจุดลงทะเบียน บูทของที่ระลึก โซนกิจกรรม, 16:30 เปิดประตูเข้าสู่สนาม, 19:00 เริ่มการแสดง',
      },
    ],
  },
  {
    id: 'venue-map',
    label: 'ผังบริเวณงาน',
    shortLabel: 'ผังงาน',
    sourceLabel: 'ผังบริเวณงาน ทางเข้า-ออก จุดลงทะเบียน และจุดบริการต่างๆ',
    slides: [
      {
        id: 'venue-map-main',
        src: '/concert-info/venue-map.jpg',
        title: 'ผังบริเวณสนามราชมังคลากีฬาสถาน (ทางเข้า จุดลงทะเบียน บูท ห้องน้ำ จุดฝากของ)',
        alt: 'ผังบริเวณงานคอนเสิร์ต กาลครั้ง 6 TATTOO STADIUM แสดงประตูทางเข้าถนนรามคำแหง ซอยรามคำแหง 24 จุดลงทะเบียน โซนของที่ระลึก ทางเข้าหลัก ห้องน้ำ จุดปฐมพยาบาล และจุดฝากของ',
      },
    ],
  },
  {
    id: 'ticket-guide',
    label: 'วิธีใช้บัตร',
    shortLabel: 'วิธีใช้บัตร',
    sourceLabel: 'ข้อมูลจากเพจ Smallroom Bangkok Pop Music Label',
    sourceUrl: TICKET_GUIDE_SOURCE_URL,
    slides: [
      {
        id: 'ticket-01',
        src: '/concert-info/ticket-01.jpg',
        title: 'หน้าปก: วิธีการใช้งานบัตร Eventpass (Online / Offline Mode)',
        shortLabel: 'หน้าปก',
        alt: 'หน้าปกวิธีการใช้งานบัตร Eventpass Application โหมดออนไลน์และออฟไลน์ สำหรับคอนเสิร์ต กาลครั้ง 6 TATTOO STADIUM',
      },
      {
        id: 'ticket-02',
        src: '/concert-info/ticket-02.jpg',
        title: 'Online Mode: เลือกงาน TATTOO STADIUM และกดดูบัตรทั้งหมด',
        shortLabel: 'ดูบัตรทั้งหมด',
        group: 'online',
        alt: 'ขั้นตอนโหมดออนไลน์ เลือกงาน กาลครั้ง 6 TATTOO STADIUM ในเมนูบัตรของคุณ แล้วกดปุ่มดูบัตรทั้งหมด',
      },
      {
        id: 'ticket-03',
        src: '/concert-info/ticket-03.jpg',
        title: 'Online Mode: ช่องทางเข้าดู "บัตรของฉัน" ผ่านหน้า Profile',
        shortLabel: 'เข้าดูบัตร',
        group: 'online',
        alt: 'ขั้นตอนโหมดออนไลน์ วิธีเข้าดูเมนูบัตรของฉัน 2 ช่องทางผ่านหน้า Profile ในแอป Eventpass',
      },
      {
        id: 'ticket-04',
        src: '/concert-info/ticket-04.jpg',
        title: 'Online Mode: วิธีส่งบัตรให้เพื่อนทางอีเมลหรือเบอร์โทร (แนะนำล่วงหน้า 7 วัน)',
        shortLabel: 'ส่งบัตร',
        group: 'online',
        alt: 'ขั้นตอนโหมดออนไลน์ วิธีการส่งบัตรให้เพื่อนผ่านอีเมลหรือเบอร์โทรศัพท์ แนะนำให้ส่งล่วงหน้า 7 วันก่อนวันงาน',
      },
      {
        id: 'ticket-05',
        src: '/concert-info/ticket-05.jpg',
        title: 'Online Mode: เปิด E-Ticket แสดง QR Code สำหรับ Check in',
        shortLabel: 'เปิด QR',
        group: 'online',
        alt: 'ขั้นตอนโหมดออนไลน์ การเปิด E-Ticket เพื่อแสดง QR Code สำหรับ Check in หน้างาน',
      },
      {
        id: 'ticket-06',
        src: '/concert-info/ticket-06.jpg',
        title: 'Offline Mode: เงื่อนไขการใช้งาน (แนะนำล็อกอินล่วงหน้าอย่างน้อย 3 วัน)',
        shortLabel: 'เงื่อนไข Offline',
        group: 'offline',
        alt: 'คำแนะนำการใช้งานโหมดออฟไลน์ แนะนำให้ล็อกอินแอป Eventpass ล่วงหน้าอย่างน้อย 3 วันก่อนวันงานและห้ามออกจากระบบ',
      },
      {
        id: 'ticket-07',
        src: '/concert-info/ticket-07.jpg',
        title: 'Offline Mode (วิธีที่ 1): สลับไปเปิด "บัตรออฟไลน์" ด้วยตัวเองผ่านเมนู Profile',
        shortLabel: 'สลับเอง',
        group: 'offline',
        alt: 'โหมดออฟไลน์วิธีที่ 1 สลับไปเปิดบัตรออฟไลน์ด้วยตัวเองผ่านหน้า Profile และเมนูมุมขวาบน',
      },
      {
        id: 'ticket-08',
        src: '/concert-info/ticket-08.jpg',
        title: 'Offline Mode (วิธีที่ 2): หน้าต่างเปิดบัตรออฟไลน์อัตโนมัติเมื่อสัญญาณไม่เสถียร',
        shortLabel: 'สลับอัตโนมัติ',
        group: 'offline',
        alt: 'โหมดออฟไลน์วิธีที่ 2 หน้าต่างแจ้งเตือนเปิดบัตรออฟไลน์อัตโนมัติเมื่อสัญญาณอินเทอร์เน็ตหน้างานไม่เสถียร',
      },
      {
        id: 'ticket-09',
        src: '/concert-info/ticket-09.jpg',
        title: 'Offline Mode: แสดง E-Ticket QR Code และช่องทางดาวน์โหลดแอป / SMS แจ้งเตือน',
        shortLabel: 'QR & แอป',
        group: 'offline',
        alt: 'โหมดออฟไลน์ การแสดง E-Ticket QR Code ในโหมดออฟไลน์ พร้อม QR ดาวน์โหลดแอป Eventpass และแจ้งเตือน SMS ล่วงหน้า',
      },
      {
        id: 'ticket-10',
        src: '/concert-info/ticket-10.jpg',
        title: 'Offline Mode: เลือกงานและกดดูบัตรทั้งหมดในโหมดออฟไลน์',
        shortLabel: 'เปิดดูบัตร',
        group: 'offline',
        alt: 'โหมดออฟไลน์ ขั้นตอนเลือกงาน กาลครั้ง 6 TATTOO STADIUM ในหน้าตั๋วของฉัน และกดดูบัตรทั้งหมด',
      },
    ],
  },
];

export const CONCERT_INFO_BY_ID: Record<ConcertInfoTabId, ConcertInfoSection> =
  CONCERT_INFO_SECTIONS.reduce(
    (acc, section) => {
      acc[section.id] = section;
      return acc;
    },
    {} as Record<ConcertInfoTabId, ConcertInfoSection>
  );
