# Faz 7.6 — Masaüstü Veri Güvenliği, Doğruluk ve Performans İyileştirmeleri Raporu

**Tarih:** 18 Aralık 2026  
**Yedek Etiketi (Öncesi):** `pre-hardening-v1` (`41685d5`)  
**Kapsam:** 19 dosya (18 güncelleme + 1 yeni modül) — ölü dosya ve paket temizliği bilerek kapsam dışında bırakıldı.

---

## 1. Pencere Kapanırken Veri Kaybını Önleme (Merkezi Flush Sistemi)

| Dosya | Ne Değişti? | Ne Amaçla Yapıldı? |
|---|---|---|
| `src/core/storage/closeFlushRegistry.ts` *(Yeni)* | `registerBeforeCloseFlusher` ve `flushAllBeforeClose` (3 saniyelik güvenlik zaman aşımı + isteğe bağlı aktif odak blur) eklendi. | Not, Ajanda ve Zihin Haritası modüllerinin birbirinden bağımsız kapanış dinleyicisi açıp çakışması yerine tek bir ortak kayıt kuyruğundan yönetilmesi için. Ayrıca aktif input/textarea'yı `blur()` ederek zihin haritasında yazım halindeki düğüm metnini kapanış öncesi kesinleştirir. |
| `src/core/storage/index.ts` | `registerBeforeCloseFlusher` ve `flushAllBeforeClose` dışa aktarıldı. | Özellik modüllerinin `@/core/storage` üzerinden temizce erişmesi için. |
| `src/core/storage/WorkspaceProvider.tsx` | Tauri `onCloseRequested` tek merkezden buraya bağlandı; ayrıca `pagehide` ve sekme gizlenince (`visibilitychange: hidden`, odak bozmadan) bekleyen kayıtları yazan tetikleyiciler eklendi. | Eskiden sadece zihin haritası kapanışı bekliyordu; artık not veya ajandada yazı yazıp anında pencereyi kapatsan bile son 300–400 ms'lik metinler kaybolmuyor. |

---

## 2. Depolama Katmanı Veri Bütünlüğü ve Yarış Durumu Düzeltmeleri

| Dosya | Ne Değişti? | Ne Amaçla Yapıldı? |
|---|---|---|
| `src/core/storage/StorageService.ts` | **1)** `writeNoteFileOnly` ve `writeMindMapFileOnly` ayrıldı; `updateNoteContent` ve `saveMindMapState` artık `workspace.json`'ı yeniden yazmıyor.<br>**2)** Varlık bazlı revizyon sayaçları eklendi (`noteRevisions`, `mindMapRevisions`, `agendaDateRevisions`).<br>**3)** `deleteTag` yeniden yazıldı: önce `runMeta` ile `workspace.json` güncelleniyor, ardından `runNoteMutation` / `runMindMapMutation` ile not ve zihin haritası dosyaları güncelleniyor; `upsertIndexEntry` ise silinmiş etiketleri süzüyor.<br>**4)** `deleteNote` artık `runNoteMutation` içinde çalışıyor; hem `deleteNote` hem `deleteMindMap` önce indeksi silip sonra dosyayı kaldırıyor.<br>**5)** `deleteFolderRecursive` not silerken `runNoteMutation` kullanıyor ve klasörsüz kalan zihin haritalarının `parentId: null` bilgisini diskteki `mindmaps/<id>.json` dosyasına da yazıyor.<br>**6)** `readAgendaRange` içinde `Promise.all` → `Promise.allSettled` yapıldı; `checkAgendaDatesExternalUpdate` içine gün bazlı `try/catch` eklendi.<br>**7)** `writeJsonAtomic` içinde `writeTextFile(tempPath)` `try` bloğuna alındı. | **1)** Her not tuş vuruşunda veya harita kaydırmasında ortak `workspace.json`'ı baştan yazıp tüm uygulamayı yeniden render etme yükünü ve ilerideki senkron çakışma riskini kaldırmak.<br>**2)** `workspace.json` değişmese de arama indeksinin hangi not/harita/günün değiştiğini bilmesi için.<br>**3)** Etiket silerken aynı anda not kaydı olursa içerik ezilmesi, silinen etiketin geri dirilmesi veya AB-BA kilitlenmesi (deadlock) oluşmasını engellemek.<br>**4)** Silinen notun devam eden bir kayıtla geri dirilmesini ("zombi not") ve bozuk indeks kaydı kalmasını önlemek.<br>**5)** Silinen klasör ID'sinin harita bir sonraki kayıtta `workspace.json`'a geri yazılmasını engellemek.<br>**6)** Tek bir bozuk ajanda gün dosyasının tüm haftalık/aylık görünümü çökertmesini önlemek.<br>**7)** Yazma yarıda kesilirse diskte artık `.tmp` dosyası bırakmamak. |

---

## 3. Dürüst Kayıt Hata Bildirimleri ve Çakışma Koruması

| Dosya | Ne Değişti? | Ne Amaçla Yapıldı? |
|---|---|---|
| `src/features/notes/NoteDetailView.tsx` | `saveState` durumuna `"error"` ve ayrı `saveError` state'i eklendi; kayıt hataları artık gizli kalan `loadError`'a değil üstteki `Tekrar Dene` düğmeli uyarı bandına yazılıyor; üst çubuk çakışmada `Çakışma`, hatada kırmızı `Kaydedilemedi` gösteriyor; `handleMoveNote` / `handleToggleTag` `try/catch` + çakışma korumasına alındı; `flushPendingNow` `async` yapılıp pencere kapanışına bağlandı. | Eskiden açık notta kayıt başarısız olsa bile kullanıcı hiçbir hata görmüyor ve üst çubukta yeşil `✓ Kaydedildi` yanmaya devam ediyordu. Artık hata görünür, bekleyen veri korunur ve tek tıkla yeniden denenebilir. |
| `src/features/mindmap/MindMapCanvas.tsx` | Çakışma bandı açıldığında `pendingSaveRef.current = false` yapan satır kaldırıldı ve L348'e `externalConflictRef.current === null` koruması eklendi; `saveSeqRef` sırası + `saveError` bandı (`Tekrar Dene`) + dürüst üst çubuk durumu (`Çakışma` / `Kaydedilemedi`) eklendi; yerel `onCloseRequested` kaldırılıp merkezi `registerBeforeCloseFlusher` + `registerBeforeLinkNavigateFlusher` kullanıldı. | Çakışma uyarısı ekrandayken kullanıcı ikinci kez `Alt+Tab` veya `Yenile` yaptığında yerel harita düzenlemelerinin sessizce silinip geçmişin sıfırlanması hatasını tamamen kapatmak ve kayıt hatalarını görünür kılmak. |
| `src/features/agenda/AgendaItemRow.tsx`, `src/features/agenda/DailyAgendaView.tsx`, `src/features/agenda/AgendaRichEditor.tsx` | `AgendaItemRow` içinde `commitItemPatch` + `saveSeqRef` + `"error"` (`Kaydedilemedi`) durumu eklendi; başarılı kayıtlarda `lastUpdatedAtRef` güncellendi; `flushPendingEdits` merkezi kapanış sistemine bağlandı; `DailyAgendaView` ve `AgendaRichEditor` tip tanımları `"error"` ve `AgendaDayDocument \| null` ile uyumlu hale getirildi. | Başarısız kayıtta sahte `Kaydedildi` yazmasını önlemek, başka bir ajanda öğesi senkronize olduğunda bu öğenin editörünün sıfırlanıp geri alma geçmişinin silinmesini engellemek ve kapanışta ajanda kaybını önlemek. |
| `src/features/agenda/QuickAddBar.tsx`, `src/features/agenda/WeeklyAgendaView.tsx` | Kayıt başarısız olursa (`null` dönerse) kullanıcının yazdığı başlık/saat artık silinmiyor; `WeeklyAgendaView` içine hızlı çift-Enter'a karşı `isSubmitting` kilidi eklendi. | Kayıt hatasında kullanıcının yazdığı görevin boşa gitmesini ve haftalık görünümde aynı görevin iki kez eklenmesini önlemek. |

---

## 4. Dinamik UUID Bağlantı Başlıkları

| Dosya | Ne Değişti? | Ne Amaçla Yapıldı? |
|---|---|---|
| `src/features/links/linkUtils.ts`, `src/features/agenda/AgendaRichEditor.tsx` | Metin seçilmeden eklenen TipTap bağlantılarında `attrs.label` alanına o anki başlığı gömmek yerine boş (`""`) bırakıldı. (Özel metin seçilip bağlanırsa seçili metin yine korunur.) | `AGENTS.md` kuralına tam uyum: bağlı bir Not/Klasör/Zihin Haritası yeniden adlandırıldığında çip metni eski adda takılı kalmak yerine anında güncel adı gösterir. |
| `src/features/agenda/agendaUtils.ts` | `extractTipTapPlainText` isteğe bağlı `metadata` parametresi alacak şekilde güncellendi; `label` boş olan bağlantılarda canlı başlığı `metadata` içinden çözüyor. | Arama sonuçları ve önizleme metinlerinde ham UUID yerine güncel başlıkların indekslenmesi için. |

---

## 5. Performans, Arama Önbelleği ve GPU Bellek İyileştirmesi

| Dosya | Ne Değişti? | Ne Amaçla Yapıldı? |
|---|---|---|
| `src/core/storage/WorkspaceProvider.tsx`, `src/features/notes/NoteDetailView.tsx`, `src/features/mindmap/MindMapCanvas.tsx`, `src/features/agenda/useAgendaData.ts` | `focusCheckVersion` (her pencere odağında artar, sadece aktif dosyaya hafif `stat()` kontrolü yapar) ile `syncVersion` (yalnızca diskte gerçek değişiklik olduğunda veya elle `Yenile` basıldığında artar) birbirinden ayrıldı. | Her `Alt+Tab` yaptığında diskte hiçbir şey değişmemişken tüm arama önbelleğinin sıfırlanmasını engellemek. |
| `src/features/search/searchIndex.ts` | **1)** `generation` sayacı ile eşzamanlı ısınma (`inFlightRefresh`) yarış durumu kapatıldı.<br>**2)** Not ve haritalar `updatedAt` yanında yerel revizyon sayacına bakarak güncelleniyor.<br>**3)** Ajanda önbelleği gün bazlı (`agendaByDate`) artımlı hale getirildi.<br>**4)** Geçici okuma hatalarında önbelleğe boş metin yazma (zehirlenme) kaldırıldı. | Tek bir ajanda onay kutusu tıklandığında yüzlerce geçmiş ajanda dosyasını baştan okumamak, klasör değişiminde eski verilerin yeni önbelleğe sızmasını önlemek ve içerik değişikliklerini anında aramaya yansıtmak. |
| `src/features/search/GlobalSearchBar.tsx` | Arama açılır menüsü kapalıyken (`!isOpen`) `workspaceSearchIndex.search(...)` çağrısı kısa devre edilip atlandı; açık bir modal diyalog (`[role="dialog"]`) varken `Ctrl+K` tetiklenmesi engellendi. | Arama kapalıyken gereksiz hesaplama/önbellek temizliğini durdurmak ve modal açıkken arama kutusunun arkada açılmasını önlemek. |
| `src/index.css` | `.workspace-glow-row::after, .workspace-glow-pill::after` üzerinden sabit `will-change: opacity;` kaldırıldı. | Yüzlerce pasif kenar çubuğu satırının ve düğmenin sürekli ayrı GPU bellek katmanında tutulmasını önlemek (Redmi Pad SE / orta seviye donanım koruması). |

---

## 6. Dokümantasyon Sadeleştirmesi ve Yeni Git İş Akışı

| Dosya | Ne Değişti? | Ne Amaçla Yapıldı? |
|---|---|---|
| `AGENTS.md` | 26 KB'dan ~6.5 KB'a indirildi: 15+ eski `backups/` satırı ve uzun CSS detay paragrafları kaldırıldı; 1–3. bölümler korundu, 4. bölüm güncel tek satırlık modül haritası ve `Phase 7.6` ile yenilendi. | Her yeni oturumda gereksiz token harcamasını azaltmak ve eskimiş bilgi karmaşasını bitirmek. |
| `DESIGN.md` | Kendi içindeki çelişkiler (gradyan/neon yasağı vs. 9 temalı aurora haleleri, statik `#252933`/`#EDEAE2` vs. güncel `--bento-canvas`/`#F1ECDB`, pasif `will-change: opacity` ifadesi) gerçek kodla uyumlu hale getirildi. | Arayüz değişikliklerinde çelişkili tasarım kurallarını ortadan kaldırmak. |

### Yeni Sürüm ve Dokümantasyon Kuralı
- **Küçük hata düzeltmesi / görsel ayar:** Anlamlı bir Git commit mesajı yeterlidir; `AGENTS.md` şişirilmez.
- **Yeni özellik / yeni modül / faz kapanışı:** Git commit + `AGENTS.md` Bölüm 4'e 1 satırlık harita güncellemesi yapılır.
- **Doğrulama:** `npx.cmd tsc --noEmit` ve `npm.cmd run build` sıfır hatayla geçti; `src/` içinde sıfır gerçek `backdrop-blur`/`filter: blur()` ve sıfır `will-change: opacity` doğrulandı.
