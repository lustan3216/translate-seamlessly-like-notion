# AnyTranslator 官網 SEO 驗收｜2026-11-29

完成 19 個市場研究、40 條路由共 760 頁的 SEO 文案與技術檢查。760 頁頁身 SHA-256 與 3,325 個圖片 alt 逐頁比對均為零差異。完整建置在隔離的 19 語系副本通過。原工作目錄的普通建置仍受既有截圖證明的路徑及同步新增的第 20 張品牌圖影響。

起點為外層 App repo `01ae1cc43`、獨立網站 repo `1af926a`，兩者均在 `main`。改前基準取自當時網站工作目錄實際建出的 `dist`，包含既有未提交的內容。關鍵字證據見 [19 市場研究](seo-market-keywords-20261129.md)。

## 檔案與差異

| 檔案 | 改動 |
| --- | --- |
| `src/translations/marketing/seo/*.json` | 19 份 head 專用翻譯，合計 760 個 title、760 個 description。首頁、功能、指南及其他頁各用符合該頁的在地詞。 |
| `src/components/SEO.tsx` | 採用各路由的專屬文案，title／description 同步至 Open Graph 和 Twitter，補齊其他市場的 `og:locale:alternate`。提供子頁麵包屑及對應頁面的 FAQ 結構化資料。 |
| `src/components/JsonLd.tsx` | 統一適用類型的 BCP 47 語言碼，App 功能列表引用既有在地名稱，文章使用實際 canonical。FAQ 沿用已顯示的問答，JSON 序列化跳脫 `<`。 |
| `src/lib/site-config.mjs`、`scripts/generate-sitemap.js`、`public/sitemap.xml` | 以 2026-11-29 這次實際改寫的日期為 760 頁的 `lastmod`，重新產生 sitemap。 |
| `scripts/prerender.mjs` | 以函式傳入完整 head，讓 `$` 等替換語法原樣進入 HTML。 |
| `scripts/check-seo.mjs` | 沿用原有 build gate，補上字元範圍、全站唯一性、語系及 canonical、爬取和索引條件、結構化資料與圖片 alt。 |
| `docs/seo-market-keywords-20261129.md`、`docs/seo-optimization-report-20261129.md` | 市場來源、文案對照、驗收結果和限制。 |

## 技術問題與修正

| 發現 | 處理結果 |
| --- | --- |
| 舊有 SEO 直接使用部分可見頁名、簡介，同值標題多出 23 筆、同值摘要多出 19 筆。 | 760 頁各兩欄皆改寫，兩欄分別全站無重複。按 Unicode 字元計，CJK 標題 17–30、摘要 62–79 字，其餘語系標題 20–60、摘要 124–160 字。 |
| `<html lang>`、canonical 和 hreflang 已有輸出，但 HTML 的 `x-default` 和 Open Graph 地區資料未受完整檢查，舊預渲染缺少 `og:locale:alternate`。 | 每一頁確認正確 BCP 47、self canonical、雙向完整 19 語系 hreflang，另含英語 `x-default`。每頁 1 個主要 OG locale、18 個 alternate。 |
| App 結構化資料含英文功能名，文章與網站的語言碼粒度不一致。 | 19 個首頁各有 MobileApplication、Organization、WebSite。App 功能、描述與頁面一致，適用的類型都有正確 `inLanguage`，Organization 與 BreadcrumbList 沿用各類型的適用欄位。App schema 未新增 `offers`、評分及評論數。 |
| 原先缺 FAQ schema，僅法律頁有 BreadcrumbList。 | 285 張有靜態 FAQ 的頁面逐題比對問答，741 張子頁有對應語系的麵包屑。合作頁的 FAQ 會載入即時佣金、追蹤等條件，靜態結構化資料略過該區。Google 自 2026-05-07 起已移除 FAQ 複合式搜尋結果。 |
| Sitemap 原先未提供 `lastmod`。 | 每個 canonical 有這次 SEO／結構化資料實質改版的日期。未把每次 build 的時間當成頁面更新日期。 |
| 舊檢查未驗證 sitemap 每個入口是否受索引規則阻擋。 | 比對 `dist` 檔、sitemap、robots、HTML 及 Vercel 路由，760 個 canonical 均對應存在且允許爬取的 HTTP 200 規則，404 保有 `noindex`。 |
| 圖片 alt 需要核對是否有英文寫死。 | 3,325 個 alt 均存在，494 個非空、2,831 個為空的裝飾或已有旁邊文字解說的圖片。跨語系唯一與同頁英文相同的非空 alt 為品牌名 `AnyTranslator`。本次 alt 修改 0 筆。 |

規範核對。[Google 多語 hreflang](https://developers.google.com/search/docs/specialty/international/localized-versions)、[Sitemap 與 lastmod](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)、[結構化資料原則](https://developers.google.com/search/docs/appearance/structured-data/sd-policies)、[Breadcrumb 規範](https://developers.google.com/search/docs/appearance/structured-data/breadcrumb)、[App 結構化資料](https://developers.google.com/search/docs/appearance/structured-data/software-app)、[Google FAQ 搜尋呈現更新](https://developers.google.com/search/updates)、[圖片 alt](https://developers.google.com/search/docs/appearance/google-images)、[Open Graph 協定](https://ogp.me/)。

## 19 語系首頁新舊對照

| 語系 | 舊 title | 新 title | 舊 description | 新 description |
| --- | --- | --- | --- | --- |
| en | AI translation for everyday life \| AnyTranslator | AI Translation App for iPhone & iPad \| AnyTranslator | Natural translations, even across languages with very different grammar and word order. Translate text, photos and video subtitles, and practice with natural AI speech. | Use AnyTranslator to translate text, photos and live conversations, read subtitles across apps, and practice speaking with an AI language coach. |
| ko | 일상을 위한 AI 번역 \| AnyTranslator | AI 번역 앱 \| AnyTranslator | 문법이 복잡하거나 어순이 크게 달라도 자연스럽게 번역합니다. 텍스트, 사진, 영상 자막을 번역하고 자연스러운 AI 음성으로 회화를 연습하세요. | AnyTranslator는 아이폰용 AI 번역 앱입니다. 메뉴를 사진으로 번역하고, 음성 번역으로 대화하고, 번역 키보드로 답장을 써 보세요. |
| ja | 毎日の暮らしに、AI翻訳を \| AnyTranslator | AI翻訳アプリ \| AnyTranslator | 文法が複雑で語順が大きく異なる言語間でも、自然な表現に翻訳。テキスト・写真・動画の字幕を翻訳し、自然なAI音声で会話を練習できます。 | AnyTranslatorはiPhoneの翻訳アプリ。カメラで看板やメニューを読み、音声翻訳で会話し、翻訳キーボードで返信を作れます。 |
| fr | La traduction IA au quotidien \| AnyTranslator | Application de traduction avec IA \| AnyTranslator | Des traductions naturelles, même entre des langues aux grammaires complexes et à l’ordre des mots très différent. Traduisez du texte, des photos et des sous-titres vidéo, puis entraînez-vous à converser avec une voix IA naturelle. | AnyTranslator est une application de traduction pour iPhone et iPad. Traduisez textes, photos et conversations, puis entraînez-vous à prendre la parole. |
| de | KI-Übersetzung für den Alltag \| AnyTranslator | Übersetzer-App für Text, Foto und Sprache \| AnyTranslator | Natürlich übersetzt, auch bei komplexer Grammatik und sehr unterschiedlicher Wortstellung. Übersetze Texte, Fotos und Videountertitel und übe Gespräche mit einer natürlichen KI-Stimme. | Übersetze Texte, Fotos und Gespräche mit AnyTranslator. Die Übersetzer-App für iPhone und iPad hilft dir beim Lesen, Schreiben und Sprechen. |
| es | Traducción con IA para cada día \| AnyTranslator | App de traducción de texto, fotos y voz \| AnyTranslator | Traducciones naturales, incluso entre idiomas con gramáticas complejas y un orden de las palabras muy distinto. Traduce textos, fotos y subtítulos de vídeos y practica conversaciones con una voz de IA natural. | AnyTranslator es una app de traducción para iPhone y iPad. Traduce textos, fotos y conversaciones y practica lo que quieres decir en otro idioma. |
| it | Traduzione IA per la vita di ogni giorno \| AnyTranslator | App di traduzione per testi, foto e voce \| AnyTranslator | Traduzioni naturali, anche tra lingue con una grammatica complessa e un ordine delle parole molto diverso. Traduci testi, foto e sottotitoli video e fai pratica di conversazione con una voce IA naturale. | AnyTranslator è un’app di traduzione per iPhone e iPad. Traduci testi, foto e conversazioni ed esercitati a parlare nelle situazioni di ogni giorno. |
| pt-br | Tradução com IA para o dia a dia \| AnyTranslator | Tradutor com IA para texto, foto e voz \| AnyTranslator | Traduções naturais, mesmo entre idiomas com gramáticas complexas e uma ordem de palavras bem diferente. Traduza textos, fotos e legendas de vídeos e pratique conversação com uma voz de IA natural. | AnyTranslator é um aplicativo de tradução para iPhone e iPad. Traduza textos, fotos e conversas e pratique o que você quer dizer em outro idioma. |
| fi | Tekoälykäännökset arkeen \| AnyTranslator | Käännössovellus iPhonelle ja iPadille \| AnyTranslator | Luontevia käännöksiä myös silloin, kun kielioppi on monimutkaista ja sanajärjestys vaihtelee paljon kielten välillä. Käännä tekstejä, kuvia ja videoiden tekstityksiä ja harjoittele keskustelua luonnollisesti puhuvan tekoälyn kanssa. | Käännä tekstiä, kuvia ja keskusteluja AnyTranslatorilla. Lue tekstityksiä muissa sovelluksissa ja harjoittele puhumista tekoälyavustajan kanssa. |
| da | AI-oversættelse til hverdagen \| AnyTranslator | AI-oversættelsesapp til iPhone og iPad \| AnyTranslator | Naturlige oversættelser på tværs af sprog, selv når grammatikken er kompleks, og ordstillingen er meget forskellig. Oversæt tekst, billeder og videoundertekster, og øv samtaler med en naturlig AI-stemme. | Oversæt tekst, billeder og samtaler med AnyTranslator. Læs undertekster i andre apps, og øv dig i at tale et nyt sprog med AI-assistenten. |
| nl | AI-vertaling voor elke dag \| AnyTranslator | AI-vertaalapp voor iPhone en iPad \| AnyTranslator | Natuurlijke vertalingen, ook tussen talen met een ingewikkelde grammatica en een heel andere woordvolgorde. Vertaal tekst, foto's en video-ondertitels en oefen gesprekken met een natuurlijke AI-stem. | Vertaal tekst, foto’s en gesprekken met AnyTranslator. Lees ondertitels in andere apps en oefen zelf met spreken met de AI-assistent. |
| no | KI-oversettelse i hverdagen \| AnyTranslator | Oversettelsesapp med KI for iPhone og iPad \| AnyTranslator | Naturlige oversettelser, også mellom språk med komplisert grammatikk og svært ulik ordstilling. Oversett tekst, bilder og undertekster til videoer, og øv på samtaler med en naturlig KI-stemme. | Oversett tekst, bilder og samtaler med AnyTranslator. Les undertekster i andre apper, og øv på å snakke et nytt språk med KI-assistenten. |
| sv | AI-översättning för vardagen \| AnyTranslator | AI-översättningsapp för iPhone och iPad \| AnyTranslator | Naturliga översättningar, även mellan språk med komplicerad grammatik och mycket olika ordföljd. Översätt text, foton och videoundertexter och öva på samtal med en naturlig AI-röst. | Översätt text, bilder och samtal med AnyTranslator. Läs undertexter i andra appar och öva på att prata ett nytt språk med AI-assistenten. |
| zh-cn | 把 AI 翻译，带进日常 \| AnyTranslator | AI 翻译软件 \| AnyTranslator | 语法复杂、语序差异大，也能译得自然地道。翻译文字、照片和视频字幕，还能用自然的 AI 语音练习对话。 | iPhone 上用 AnyTranslator 翻译文字、照片和语音对话。看菜单时可以拍照，回消息时可用翻译键盘，看外语视频还能对照字幕。 |
| zh-tw | AI 翻譯與語言學習 App \| AnyTranslator | AI 翻譯 App \| AnyTranslator | 文法複雜、語序差很大，也能翻得自然道地。翻譯文字、照片和影片字幕，還能用自然 AI 語音練習對話。 | 用 AnyTranslator 在 iPhone 上翻譯文字、照片和對話。看不懂菜單可以拍照，回訊息可用翻譯鍵盤，追外語影片還能對照字幕。 |
| id | Terjemahan AI untuk keseharian \| AnyTranslator | Aplikasi penerjemah bahasa AI \| AnyTranslator | Terjemahan tetap terdengar alami, bahkan untuk bahasa dengan tata bahasa rumit dan susunan kata yang jauh berbeda. Terjemahkan teks, foto, dan subtitel video, lalu berlatih percakapan dengan suara AI yang alami. | AnyTranslator adalah aplikasi penerjemah bahasa untuk iPhone. Terjemahkan teks dan foto, ikuti percakapan, atau balas pesan lewat keyboard penerjemah. |
| vi | Dịch AI cho cuộc sống hằng ngày \| AnyTranslator | Ứng dụng dịch AI cho iPhone \| AnyTranslator | Bản dịch tự nhiên, ngay cả giữa những ngôn ngữ có ngữ pháp phức tạp và trật tự từ rất khác nhau. Dịch văn bản, ảnh và phụ đề video, rồi luyện hội thoại với giọng AI tự nhiên. | AnyTranslator là ứng dụng dịch AI cho iPhone. Dịch ảnh và văn bản, theo dõi hội thoại bằng giọng nói và dùng bàn phím dịch để soạn tin nhắn. |
| th | แปลภาษาด้วย AI สำหรับทุกวัน \| AnyTranslator | แอปแปลภาษา AI สำหรับ iPhone \| AnyTranslator | แปลได้เป็นธรรมชาติ แม้ภาษาจะมีไวยากรณ์ซับซ้อนและเรียงคำต่างกันมาก แปลข้อความ รูปภาพ และคำบรรยายวิดีโอ พร้อมฝึกสนทนากับ AI ที่พูดด้วยเสียงเป็นธรรมชาติ | AnyTranslator คือแอปแปลภาษาสำหรับ iPhone ใช้แปลข้อความและรูปภาพ แปลเสียงเวลาคุยกัน และร่างคำตอบด้วยแป้นพิมพ์แปลภาษาในแอปที่รองรับ |
| ru | ИИ-перевод на каждый день \| AnyTranslator | Приложение-переводчик с ИИ для iPhone и iPad \| AnyTranslator | Естественный перевод даже между языками со сложной грамматикой и очень разным порядком слов. Переводите текст, фото и субтитры к видео и тренируйте разговорную речь с ИИ, который говорит естественным голосом. | AnyTranslator — приложение-переводчик для iPhone и iPad. Переводите тексты, фотографии и разговоры и тренируйте речь на другом языке с ИИ. |

## 預渲染抽查與頁身比對

`dist/index.html` 和 `dist/_localized/en/index.html` 逐位元組相同。下表 21 張頁面涵蓋首頁、語音翻譯和翻譯鍵盤。每張均有本語系的 self canonical、20 個 hreflang（含 `x-default`）及 18 個 `og:locale:alternate`，`og:title`、`og:description` 與 head 文案一致。

| 語系 | `html lang`／`og:locale` | 首頁 title | `/features/voice` title | `/features/keyboard` title |
| --- | --- | --- | --- | --- |
| en | en-US／en_US | AI Translation App for iPhone & iPad \| AnyTranslator | Live Voice Translator for Conversations \| AnyTranslator | Translation Keyboard for iPhone & iPad \| AnyTranslator |
| ja | ja-JP／ja_JP | AI翻訳アプリ \| AnyTranslator | リアルタイム音声翻訳 \| AnyTranslator | iPhone翻訳キーボード \| AnyTranslator |
| de | de-DE／de_DE | Übersetzer-App für Text, Foto und Sprache \| AnyTranslator | Sprachübersetzer mit Untertiteln \| AnyTranslator | Übersetzungstastatur für iPhone und iPad \| AnyTranslator |
| ko | ko-KR／ko_KR | AI 번역 앱 \| AnyTranslator | 실시간 음성 번역 \| AnyTranslator | 아이폰 번역 키보드 \| AnyTranslator |
| zh-tw | zh-TW／zh_TW | AI 翻譯 App \| AnyTranslator | 即時語音與對話翻譯 \| AnyTranslator | iPhone 翻譯鍵盤 \| AnyTranslator |
| pt-br | pt-BR／pt_BR | Tradutor com IA para texto, foto e voz \| AnyTranslator | Tradutor de voz com legendas bilíngues \| AnyTranslator | Teclado tradutor para iPhone e iPad \| AnyTranslator |
| ru | ru-RU／ru_RU | Приложение-переводчик с ИИ для iPhone и iPad \| AnyTranslator | Голосовой переводчик с субтитрами \| AnyTranslator | Клавиатура с переводчиком для iPhone и iPad \| AnyTranslator |

改前與改後 `dist/prerender-manifest.json` 的 760 個 URL 完全一致。逐 URL 取 `<body>` 內的原始 HTML 算 SHA-256，**760/760 相符**。完整頁身已逐位元組一致，因此抽取純文字並扣除 script／JSON-LD 後仍為 **0 頁差異**。逐頁依順序比對的 3,325 個 alt 也完全一致。比對序列以「URL、空格、該頁 body SHA-256、換行」串接，總 SHA-256 為 `001b53955c17bb5b1b57f1c2f010118a6e47b00bbd3b780145fda108bb1aae6d`。

## 指令與實際輸出

- 在網站工作目錄執行 `PATH=/opt/homebrew/bin:$PATH npm run build`。一般建置先遇到缺少忽略的 `adopted.json`，補用原始證明後，看到現成的停止狀態截圖憑證綁定另一個 checkout 的絕對路徑，輸出 `Native App image verification failed: Stopped-state PNG must remain in local capture output.`。之後同一工作目錄又出現同步新增的烏克蘭語社群卡，普通建置在 `check-visual-refresh.mjs:40` 回報 `20 !== 19`。
- 在獨立副本執行完整 `npm run build`，回傳 **0**。副本採原 19 語系的社群圖 manifest，並以 `ANYTRANSLATOR_APP_REPO` 讀取既有 App Git 基準。原生截圖的驗證以一次性 Node `--import` 指向原始證據 checkout 的相同檢查入口。原生檢查程式、政策、索引和使用的素材共 30 個檔案已與本次輸入逐位元組比對，仍驗證原始 PNG、SHA-256 與簽核紀錄。
- `./node_modules/.bin/tsc --noEmit -p tsconfig.app.json` 回傳 **0**。`git -C website diff --check` 回傳 **0**。
- 在隔離輸出逐項置入五種回歸測試，`check:seo` 都回傳 **1**。變更為 HTML `x-default` 遺失、OG alternate 遺失、頁面誤設 `noindex`、FAQ 語言錯誤與圖片 alt 遺失。測試後還原隔離輸出的原始位元組。

隔離環境建置最後 30 行

```text
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 5.14s
Browserslist: browsers data (caniuse-lite) is 25 months old. Please run:
  npx update-browserslist-db@latest
  Why you should do it regularly: https://github.com/browserslist/update-db#readme
Pre-rendered 760 localized pages plus a 404 page.

> vite_react_shadcn_ts@0.0.0 check:seo
> node scripts/check-seo.mjs

SEO checks passed: 760 static pages across 40 routes; unique localized metadata, reciprocal hreflang/x-default, OG locales, sitemap lastmod, robots and true 404 routing.
Structured data and image checks passed: 285 localized FAQs, 741 breadcrumbs, 3325 image alt attributes.

> vite_react_shadcn_ts@0.0.0 check:visuals
> node scripts/check-visual-refresh.mjs && node scripts/check-native-app-images.mjs && node scripts/check-localized-ui-images.mjs --complete

App demo video checks passed: 18 configured entries.
Localized UI checks passed: 236 reviewed derivative(s), exact native source/hash, generated-output hash, actual dimensions and aspect ratio. These are edited UI images, not unedited native captures.
Brand/source checks passed: 19 original localized brand cards, no active rejected or obsolete imagery. Native screenshot coverage is checked separately.
Native capture records: 11/11 primary and 8 supplementary source records validated (繁中本地 review). Native WebP files verified: 15; source-only records: 4.
Independent artifact source receipts: 11 primary captures, 19 total images.
Current main 25040c54255b2f7dd073965a749f19ec378e9677: 11/11 primary captures, 18/19 preserved images; 0 historical draft primaries and 0 historical images.
Published native App images: 13 distinct screenshots; attributed photo/video examples stay withheld from the page index.
Verified native review: 19/19 original captures; actual source counts {"25040c54255b2f7dd073965a749f19ec378e9677":18,"93faf63c25e8642d85909c0b3f3f99ecd2a93b3c":1}. Additional-source images are not relabelled as the content baseline.
Deferred locales: 18; no fallback and no claim of completed screenshots for those locales.
Native App image checks passed: independently verified actual-source receipts, exact locale coverage, raw PNG hashes and full-frame WebP output. Actual screen content and interaction still need visual review.
Presentation image coverage passed: 19 locales; native source language stays explicit for shared document examples.
Localized UI checks passed: 236 reviewed derivative(s), exact native source/hash, generated-output hash, actual dimensions and aspect ratio. These are edited UI images, not unedited native captures.
```

## 驗證界線與後續

- 本機 760 條 sitemap URL 的檔案及託管規則全數驗證。正式站唯讀連線逾時，Codex 內建瀏覽器回報 `The browser access host is unavailable`，因此正式站實際 HTTP 狀態、各地區可達性與搜尋引擎收錄仍待驗。這次成果留在本機。
- FAQ 為 Schema.org 頁面標註。Google 的 App 複合式結果另有實際評分或評論與價格的條件，本次只驗 schema 和內容相符。
- 若要評估可見標題，先用 Search Console 觀察實際查詢、曝光與 Google 選用的標題。可先針對繁中首頁試驗在現有標題中自然加入「翻譯 App」，其他功能頁先量現有的「語音翻譯」和「鍵盤翻譯」查詢。[Google 搜尋標題原則](https://developers.google.com/search/docs/appearance/title-link)
- 發布後建議由 owner 的已驗證帳戶提交 sitemap，抽查各市場的首頁和功能頁。英語與歐洲市場先看 Google Search Console／Bing，日本和台灣亦可優先查 Google，韓國查 Naver、俄羅斯查 Yandex、中國大陸查百度。站長平台資料為後續索引證據。
- 本次開啟的建置、唯讀探測與研究程序均已結束。原始截圖證據留在既有 worktree，本次的隔離副本和臨時連結已釋放。
