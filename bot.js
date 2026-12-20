// Node 20+
import { load } from "cheerio";
import fs from "node:fs/promises";

const TABAN = "https://asenachat.com/api/bot/v1";
const JETON = process.env.ASENA_BOT_TOKEN;
const KANAL_ID = process.env.ASENA_KANAL_ID;
const SINEMA_URL = "https://biletinial.com/tr-tr/sinema";
const KAYIT = "./son-gonderim.json";

async function asena(yol, yontem = "GET", govde) {
  const r = await fetch(TABAN + yol, {
    method: yontem,
    headers: { Authorization: "Bot " + JETON, "Content-Type": "application/json" },
    body: govde ? JSON.stringify(govde) : undefined,
  });
  if (!r.ok) throw new Error(`ASENA ${r.status}: ${await r.text()}`);
  return r.json();
}

async function filmleriGetir() {
  const html = await fetch(SINEMA_URL, {
    headers: { "User-Agent": "ASENA-Bot/1.0 (+iletisim@ornek.com)" },
  }).then((r) => r.text());

  const $ = load(html);
  const gorulen = new Set();
  const filmler = [];

  $("h3 a[href*='/tr-tr/sinema/']").each((_, el) => {
    const ad = $(el).text().trim();
    const url = new URL($(el).attr("href"), SINEMA_URL).href;
    if (!ad || gorulen.has(url)) return;
    gorulen.add(url);

    const metin = $(el).closest("li").text();
    const fiyat = metin.match(/₺\s?\d+/)?.[0];
    filmler.push({ ad, url, fiyat });
  });

  return filmler;
}

// Her mesaj en fazla 25 film içerir (5 satır x 5 düğme)
function mesajlariOlustur(filmler) {
  const gruplar = [];
  for (let i = 0; i < filmler.length; i += 25) {
    gruplar.push(filmler.slice(i, i + 25));
  }

  return gruplar.map((grup, i) => {
    const description = grup
      .map((f) => `• **${f.ad}**${f.fiyat ? ` — ${f.fiyat}'den` : ""}`)
      .join("\n");

    const components = [];
    for (let s = 0; s < grup.length; s += 5) {
      components.push({
        type: "row",
        items: grup.slice(s, s + 5).map((f) => ({
          type: "button",
          style: "baglanti",
          label: f.ad.slice(0, 80),
          url: f.url,
        })),
      });
    }

    return {
      embed: {
        title: i === 0 ? "🎬 Bu hafta vizyondaki filmler" : "🎬 Vizyondaki filmler (devamı)",
        description,
        footer: "Kaynak: biletinial.com",
        color: "mavi",
      },
      components,
    };
  });
}

async function okuKayit() {
  try {
    return JSON.parse(await fs.readFile(KAYIT, "utf8"));
  } catch {
    return {};
  }
}

async function gonderimKontrol() {
  const gun = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Istanbul",
    weekday: "short",
  }).format(new Date());
  if (gun !== "Fri" && !process.env.TEST) return;

  const hafta = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Istanbul",
  });
  const kayit = await okuKayit();
  if (kayit.son === hafta && !process.env.TEST) return;

  const filmler = await filmleriGetir();
  if (filmler.length === 0) {
    console.error("Film bulunamadı, sayfa yapısı değişmiş olabilir.");
    return;
  }

  for (const mesaj of mesajlariOlustur(filmler)) {
    await asena(`/channels/${KANAL_ID}/messages`, "POST", mesaj);
  }

  await fs.writeFile(KAYIT, JSON.stringify({ son: hafta }));
  console.log(`${hafta} haftası için ${filmler.length} film gönderildi.`);
}

await gonderimKontrol();