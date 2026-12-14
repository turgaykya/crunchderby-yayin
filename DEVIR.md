# CrunchDerby – devir notu (2026-12-14)

Bu not, 13 Aralık oturumunun işlerini devralacak kişi ya da oturum içindir. Kalıcı bilgi ekip notları sayfasındadır. Bu dosya oraya nasıl girileceğini, nelerin bittiğini ve nelerin açık kaldığını gösterir.

## 1. Kaynaklar

| Ne | Nerede |
|---|---|
| Ekip notları (kurallar, motor, görevler, kayıtlar) | Artifact "CrunchDerby ekip notları", slug `1adc7fad-1952-4261-8d6a-23726ec2e801` (yalnız sahibine açık) |
| Video arşivi (herkese açık) | Artifact "CrunchDerby videoları", slug `78a2a3d8-0760-484c-8739-f5844f73b134` |
| Kararlar | Notlar sayfasında `team/kararlar.md` (§3 ASMR, §4 görünüm kuralı, §5 tek yazar, §6 futbol, §9 hikâye döngüsü) |
| Gece görevleri | `team/gorevler/*.md` (sezon 21:30, nesne 22:13, ASMR 00:30, futbol 02:30, sabah 07:30, haftalık Pazar 11:23) |
| Motor | `engine/engine3d.js`, `engine/render3d.py` (ASMR), `engine/matchsim.html`, `engine/render_match.py` (maç) |
| Not aracı | `engine/notes.py` (get, stock, patch, verify) |
| Drive araçları | `engine/drive/` ve bu repoda `tools/` (drive-upload, drive-ls, drive-cancel) |
| Kontrol araçları | `engine/qa_episode.py`, `engine/qa_match.py`, `engine/viewer_check.py` |

## 2. Değişmez kurallar

- **Kimlik bilgileri:** GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN değerleri asla yazdırılmaz, dosyaya ya da mesaja konmaz. Drive komutlarının çıktısı `grep -viE "token|secret|client_id"` ile süzülür.
- **Platformlar:** YouTube, TikTok, Windsor ya da Metricool'a yükleme, gönderi ya da planlama yok. Metricool'da yalnız adı `get` ile başlayan araçlar kullanılır. Kullanıcı Drive'dan alıp elle paylaşır.
- **Drive:** Videolar yalnız `drive-upload.mjs` ile `CrunchDerby/Onay`'a gider. Drive'da hiçbir şey silinmez; yalnız Onay → Iptal taşınır (`drive-cancel.mjs`).
- **Tek yazar:** Motoru ve notları aynı anda tek oturum değiştirir. Yayımlamadan önce canlı sürüm yeniden okunur ve `base_version` ile yayımlanır. Gece görevleri çalışırken onların değişikliklerinin üstüne yazılmaz.
- **Kontrol sırası:** Her video önce izleyici-denetçi (ayrı agent, model opus), sonra kurgu-paketleme (ayrı agent, model sonnet) kontrolünden geçer. En çok 2 düzeltme turu; 2 turdan sonra blocker kalırsa video teslim edilmez.
- **Görünüm:** Kusur düzeltmeleri onaysız uygulanır. Yeni format, sahne, kamera, renk ya da ekran yazısı önce yan yana önizlemeyle kullanıcıya gider (kararlar §4).
- **İçerik:** Yalnız nesne; meyve, yiyecek, marka, logo ve yazı yok. Başka üreticinin videosu birebir kopyalanmaz. Dışarıdan skill paketi linkle kurulmaz; fikir alınır, kurallara yazılır.
- **Metin:** Başlıklarda #Shorts yok. Bahis dili ve "sonraki videoda…" sözü yok. "Yorumlara X yaz, DM'den göndereyim" gibi yorum karşılığı vaat yok.

## 3. 13 Aralık'ta bitenler

| İş | Sonuç |
|---|---|
| KÜP TURU formatı | Onaylandı ve motorda: 5 tur (50→100→250→500→1000 kesim), 67,75 sn, her turda kamera biraz yaklaşır. |
| 16 Aralık bölümleri | Onay'da: öğle `2026-12-16-yt-ogle-knit-sweater-block.mp4` (KÜP TURU, 12:00), akşam `2026-12-16-yt-aksam-honeycomb-paper.mp4` (PARÇA, 18:00, baştan 0,3 sn ve sondan 1,2 sn kırpıldı). İkisi de iki kontrolden ilk turda geçti; arşiv kopyaları ve kayıtları notlarda. |
| Oyun nesneleri | Kararlar §3'e girdi. Nesne ekibi zar (kırmızı), bilardo topu (numarasız, mavi çizgili) ve yılbaşı süsünü ekledi. Süs 31 Aralık özel bölümüne ayrıldı. |
| Hikâye döngüsü (kararlar §9) | Risk, büyük soru, ters köşe, yeniden kanca. Başlık kalıpları 17 Aralık'tan itibaren uygulanıyor; "dışı sade, içi farklı" nesne ölçütü nesne.md'de. |
| Onaylı iki kart | KÜP TURU'nda 1-4. tur sonunda "NEXT 100 CUTS" / "FINAL 1,000 CUTS" hapı (`render3d.py` `draw_next`). Maçta devre arası soru satırı ("KİM KIRACAK?" ya da "<GERİDEKİ> DÖNEBİLİR Mİ?"), devre arası 1,8 sn (`matchsim.html`). Eski dosyalar notlar sayfasında `archive/` altında. |
| Skill fikirleri | Viral çözümleme (sezon.md → `season.viral`), 5 aday kanca ve puanlama (`hook_candidates`, `hook_formula`), haftalık raporda kat oranı (winners eşiği 3x). |
| Lab fikirleri | `football_lab.ideas`'a `metro-harita` (sezon metro haritası) ve `kadro-katman` (katman katman ilk 11) eklendi. |
| Video skill listesi | 10 repo incelendi, hiçbiri kurulmadı (Remotion lisansı, ticari olmayan lisans, seslendirme odağı). claude-animated-shorts'un three.js ışık, kontur ve lens bulanıklığı tarifleri T-17'ye kaynak yazıldı. |

## 4. Açık işler

| Öncelik | İş | Sahip | Not |
|---|---|---|---|
| 1 | 17 Aralık bölümlerini kontrol et | ASMR gece üretimi | Öğle bilardo topu, akşam zar. Yeni başlık kalıbı ve KÜP TURU ise NEXT kartıyla çıkmalı. Sabah mesajında izleyici-denetçi sonucuna bak. |
| 2 | D-20261213-30: CUBES sayacı tur sonunda gerçek sayıya oturmuyor (%0,3-0,4 eksik) | kullanıcı oturumu | Tur sonunda sayaç (nx+1)(ny+1)(nz+1) değerine sabitlenmeli. Kusur düzeltmesi, onaysız. |
| 3 | D-20261213-28: yığının sol kenarı ve 1000 turunda sağ yüz Shorts butonlarının altına giriyor | kullanıcı oturumu | Kadraj düzeltmesi; kamera açısı değişmeden. |
| 4 | D-20261212-10 (major): PARÇA'da gövdeden küplere geçişte tek kare atlama | nesne ekibi | Desen gövdeyle hizalı kalsın, geçiş 4-6 kareye yayılsın. |
| 5 | D-20261213-29: eksen değişiminde bıçak tek kare sıçrıyor | nesne ekibi | |
| 6 | D-20261213-1: PARÇA sonunda 1,5 sn donukluk | nesne ekibi | 13 Aralık gecesi "düzeltildi (aday)". Bir sonraki PARÇA bölümünde `end_hold_s` ≤ 0,6 doğrulansın. |
| 7 | T-17: nesneleri three.js tarifleriyle daha iyi çizmek | nesne ekibi | Sonuç yan yana önizlemeyle kullanıcıya gider. |
| 8 | Lab prototipleri: metro-harita, kadro-katman | futbol ekibi | Lab sırasına göre. Sonuçlar iki kaynakla doğrulanır; logo ve oyuncu fotoğrafı yok. |
| 9 | 31 Aralık özel bölümü | ASMR gece üretimi | Nesne ornament-ball (reserved). |
| 10 | Bekleyen kullanıcı önerileri U-20261213-1/2/3 | kullanıcı | Tel kalınlığı, kahverengi nesnelerde yığın rengi, bilye yarışı kural yazısı. `team.user_proposals`'ta "kullanıcıda". |

## 5. Nasıl yapılır

**Notları değiştirmek**
1. `get_artifact` ile canlı sürümü al, `read_file` ile `notes.json`'u indir.
2. Yama dosyası yaz (`set`, `upsert` (id'ye göre tüm kaydı değiştirir), `append`, `remove`).
3. `python3 notes.py patch notes.json yama.json -o yeni.json`, sonra `python3 notes.py verify yeni.json yama.json`.
4. `publish_files` ile `base_version` = canlı sürüm. Çakışma olursa yeniden oku, yamayı yeniden uygula.

**Video teslim etmek**
1. `qa_episode.py <bölüm klasörü>` (klasörde spec.json ve caption.txt: `CAPTION:`, `SEARCH:`, `HASHTAGS:`, `PINNED:` satırları).
2. `viewer_check.py --kind asmr --out <klasör> --cover <saniye> <video.mp4>`. `--cover` saniye alır, dosya değil.
3. İzleyici-denetçiye yalnız görev tanımı, viewer_check.py, video klasörü ve format standardı verilir; üretim notları verilmez.
4. Drive: `node ./drive/drive-upload.mjs <gün>-yt-<ogle|aksam>-<nesne>.mp4 meta.json 2>&1 | grep -viE "token|secret|client_id"`. meta.json: `title` (≤ 92 karakter), `description` (iki cümle ve hashtag'ler), `tags` (# olmadan), `platforms`.
5. Arşiv kopyası: `ffmpeg -i <video> -c:v libx264 -preset medium -b:v 2000k -maxrate 2600k -bufsize 4000k -pix_fmt yuv420p -c:a copy -movflags +faststart <kopya.mp4>`. Kopya video arşivine `upload_asset` ile yüklenir, dönen `/_blob/...` yolu bölüm kaydına `archive_blob` olarak yazılır.

**Uzun KÜP TURU render'ı**

Tam KÜP TURU (~146 bin küp) tek süreçte ~3,5 saat sürer ve 2 saatlik arka plan sınırını aşar. Kare aralıklarını ayrı süreçlerde aynı kodlayıcı ayarlarıyla render edip birleştirmek sorunsuz çalıştı: 3 parça, ~112 dk; birleşim yerlerinde kopukluk yok.

```python
# seg.py — Render frames [a, b) of a spec to a video-only segment with render3d.py's encoder settings.
# Kullanım: python3 seg.py <motor klasörü> <spec.json> <a> <b> <çıktı.mp4>
import sys, os, time, subprocess
sys.path.insert(0, sys.argv[1])
import render3d as R
spec_p, a, b, out = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
spec = R.load_spec3d(spec_p)
sess = R.Session(spec, "auto")
fps = sess.fps
cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{R.rc.FW}x{R.rc.FH}",
       "-r", str(fps), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", out + ".part.mp4"]
enc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
t0 = time.time()
try:
    for f in range(a, b):
        enc.stdin.write(sess.frame(f / fps).tobytes())
        if (f - a) % 30 == 0:
            el = time.time() - t0; d = f - a
            sys.stderr.write(f"frame {f} ({d}/{b-a}) ~{el / max(1, d) * (b - f) / 60:.1f} min left\n"); sys.stderr.flush()
    enc.stdin.close(); assert enc.wait() == 0
    os.replace(out + ".part.mp4", out)
finally:
    sess.close()
```

1. Sesi tek başına üret: `render3d.py`'yi normal başlat; `.m4a` yazıldıktan sonra durdurabilirsin (ses video döngüsünden önce yazılır).
2. Parçalar (2032 kare için örnek: 0-1100, 1100-1620, 1620-2032) `setsid nohup python3 seg.py ... &` ile ayrı süreçlerde başlatılır.
3. Birleştirme: `ffmpeg -f concat -safe 0 -i list.txt -i <ses.m4a> -map 0:v:0 -map 1:a:0 -c copy -shortest -movflags +faststart <video.mp4>`.
4. Kapak: `ffmpeg -ss 66.5 -i <video.mp4> -frames:v 1 cover.png`.

**PARÇA'da zamanlama sınırı aşılırsa (R-20261213-1)**

`first_motion_s` ≤ 0,5 ve `end_hold_s` ≤ 0,6 olmalı. Motor düzelene kadar baştan ve sondan kırpılabilir (16 Aralık akşam: `-ss 0.3`, süre −1,2 sn, ses kısa fade), sonra iki ölçü yeniden alınır. Kırpma, bölüm kaydına ve `render.json`'a yazılır.

## 6. Dikkat

- Instagram arka arkaya birkaç indirmeden sonra 429 verir; 1-2 dakika bekleyip tekrar denenir.
- Notlar sayfası gece görevleriyle paylaşılır. 21:30-01:00 ve 02:30-03:30 arası yayımlamadan önce `runs` ve `night_flow`'a bakılır.
- Remotion tabanlı bir araca geçilirse önce Remotion'ın şirket lisansı doğrulanmalı.
