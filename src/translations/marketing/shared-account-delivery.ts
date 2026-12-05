import type creemCopy from "./creem-preview.json";

type DeliveryCopy = {
  sectionTitle: string;
  bindSteps: [string, string, string];
  activationSteps: [string, string];
  resendSummary: string;
  paymentPending: string;
};

export const accountDeliveryCopy = {
  en: {
    sectionTitle: "Connect the app",
    bindSteps: [
      "In AnyTranslator, go to Account and tap Sign in.",
      "In your browser, sign in with your subscription email and its 6-digit code.",
      "Approve if the codes match.",
    ],
    activationSteps: [
      "Open the activation email sent to your checkout address.",
      "Tap the link to open AnyTranslator and activate your subscription.",
    ],
    resendSummary: "Send a new activation link to your checkout email.",
    paymentPending: "Payment confirmation pending. If you paid, refresh your access below.",
  },
  ko: {
    sectionTitle: "앱 연결",
    bindSteps: [
      "AnyTranslator에서 계정으로 이동해 로그인을 탭하세요.",
      "브라우저에서 구독 이메일과 그곳으로 받은 6자리 코드로 로그인하세요.",
      "코드가 일치하면 연결을 승인하세요.",
    ],
    activationSteps: [
      "결제 이메일로 받은 활성화 메일을 여세요.",
      "링크를 누르면 AnyTranslator가 열리고 구독이 활성화됩니다.",
    ],
    resendSummary: "결제 이메일로 새 활성화 링크를 보내세요.",
    paymentPending: "결제 확인 대기 중입니다. 결제했다면 아래에서 권한을 새로고침하세요.",
  },
  ja: {
    sectionTitle: "アプリを連携",
    bindSteps: [
      "AnyTranslator の「アカウント」で「ログイン」をタップします。",
      "ブラウザーで、申し込み時のメールアドレスと届いた6桁のコードでログインします。",
      "コードが一致したら連携を承認します。",
    ],
    activationSteps: [
      "決済時のアドレスに届いた有効化メールを開きます。",
      "リンクをタップして AnyTranslator を開き、サブスクリプションを有効にします。",
    ],
    resendSummary: "決済時のアドレスに新しい有効化リンクを送信します。",
    paymentPending: "決済確認中です。お支払い済みなら下から利用状況を更新してください。",
  },
  fr: {
    sectionTitle: "Associer l’app",
    bindSteps: [
      "Dans AnyTranslator, touchez Se connecter dans Compte.",
      "Dans le navigateur, utilisez l’e-mail de l’abonnement et le code à 6 chiffres reçu à cette adresse.",
      "Approuvez la connexion si les codes correspondent.",
    ],
    activationSteps: [
      "Ouvrez l’e-mail d’activation envoyé à l’adresse de paiement.",
      "Touchez le lien pour ouvrir AnyTranslator et activer votre abonnement.",
    ],
    resendSummary: "Envoyez un nouveau lien d’activation à l’adresse de paiement.",
    paymentPending: "Paiement en attente de confirmation. Si vous avez payé, actualisez l’accès ci-dessous.",
  },
  de: {
    sectionTitle: "App verbinden",
    bindSteps: [
      "Tippe in AnyTranslator unter Konto auf Anmelden.",
      "Melde dich im Browser mit deiner Abo-E-Mail und dem dorthin gesendeten 6-stelligen Code an.",
      "Bestätige die Verbindung bei übereinstimmenden Codes.",
    ],
    activationSteps: [
      "Öffne die Aktivierungs-E-Mail an deine Kaufadresse.",
      "Öffne per Link AnyTranslator und aktiviere dein Abo.",
    ],
    resendSummary: "Sende einen neuen Aktivierungslink an deine Kaufadresse.",
    paymentPending: "Zahlungsbestätigung steht aus. Schon bezahlt? Aktualisiere unten deinen Zugriff.",
  },
  es: {
    sectionTitle: "Vincular la app",
    bindSteps: [
      "En AnyTranslator, toca Iniciar sesión en Cuenta.",
      "En el navegador, inicia sesión con el correo de tu suscripción y el código de 6 dígitos recibido allí.",
      "Aprueba la conexión si los códigos coinciden.",
    ],
    activationSteps: [
      "Abre el correo de activación enviado a la dirección del pago.",
      "Toca el enlace para abrir AnyTranslator y activar tu suscripción.",
    ],
    resendSummary: "Envía un nuevo enlace de activación al correo del pago.",
    paymentPending: "Pago pendiente de confirmación. Si ya has pagado, actualiza tu acceso abajo.",
  },
  it: {
    sectionTitle: "Collega l’app",
    bindSteps: [
      "In AnyTranslator, tocca Accedi in Account.",
      "Nel browser, accedi con l’e-mail dell’abbonamento e il codice a 6 cifre ricevuto lì.",
      "Conferma se i codici coincidono.",
    ],
    activationSteps: [
      "Apri l’e-mail di attivazione inviata all’indirizzo del pagamento.",
      "Tocca il link per aprire AnyTranslator e attivare l’abbonamento.",
    ],
    resendSummary: "Invia un nuovo link di attivazione all’e-mail del pagamento.",
    paymentPending: "Pagamento da confermare. Se hai pagato, aggiorna l’accesso qui sotto.",
  },
  "pt-br": {
    sectionTitle: "Vincular o app",
    bindSteps: [
      "No AnyTranslator, toque em Entrar na área Conta.",
      "No navegador, entre com o e-mail da assinatura e o código de 6 dígitos enviado a ele.",
      "Aprove a conexão se os códigos coincidirem.",
    ],
    activationSteps: [
      "Abra o e-mail de ativação enviado ao endereço da compra.",
      "Toque no link para abrir o AnyTranslator e ativar a assinatura.",
    ],
    resendSummary: "Envie um novo link de ativação ao e-mail da compra.",
    paymentPending: "Pagamento aguardando confirmação. Se já pagou, atualize seu acesso abaixo.",
  },
  fi: {
    sectionTitle: "Yhdistä sovellus",
    bindSteps: [
      "Napauta AnyTranslatorin Tili-osiossa Kirjaudu sisään.",
      "Kirjaudu selaimessa tilauksen sähköpostilla ja siihen lähetetyllä 6-numeroisella koodilla.",
      "Hyväksy yhdistäminen, jos koodit täsmäävät.",
    ],
    activationSteps: [
      "Avaa maksussa käyttämääsi osoitteeseen lähetetty aktivointiviesti.",
      "Avaa AnyTranslator linkistä ja aktivoi tilauksesi.",
    ],
    resendSummary: "Lähetä uusi aktivointilinkki maksusähköpostiisi.",
    paymentPending: "Maksu odottaa vahvistusta. Jos maksoit, päivitä käyttöoikeutesi alta.",
  },
  da: {
    sectionTitle: "Tilknyt appen",
    bindSteps: [
      "Tryk på Log ind under Konto i AnyTranslator.",
      "Log ind i browseren med abonnementets e-mail og den 6-cifrede kode, du fik dér.",
      "Godkend tilknytningen, hvis koderne matcher.",
    ],
    activationSteps: [
      "Åbn aktiveringsmailen sendt til din betalingsadresse.",
      "Tryk på linket for at åbne AnyTranslator og aktivere abonnementet.",
    ],
    resendSummary: "Send et nyt aktiveringslink til din betalingsadresse.",
    paymentPending: "Afventer betalingsbekræftelse. Har du betalt, så opdater din adgang nedenfor.",
  },
  nl: {
    sectionTitle: "App koppelen",
    bindSteps: [
      "Tik in AnyTranslator onder Account op Inloggen.",
      "Log in je browser in met je e-mailadres voor het abonnement en de 6-cijferige code die je daarop ontving.",
      "Bevestig de koppeling als de codes overeenkomen.",
    ],
    activationSteps: [
      "Open de activeringsmail die naar je betaaladres is gestuurd.",
      "Open AnyTranslator via de link om je abonnement te activeren.",
    ],
    resendSummary: "Stuur een nieuwe activeringslink naar je e-mailadres voor de betaling.",
    paymentPending: "Betaling nog niet bevestigd. Al betaald? Vernieuw hieronder je toegang.",
  },
  no: {
    sectionTitle: "Koble til appen",
    bindSteps: [
      "Trykk på Logg inn under Konto i AnyTranslator.",
      "Logg inn i nettleseren med e-postadressen for abonnementet og den 6-sifrede koden du fikk der.",
      "Godkjenn tilkoblingen hvis kodene stemmer.",
    ],
    activationSteps: [
      "Åpne aktiveringsmeldingen sendt til betalingsadressen din.",
      "Trykk på lenken for å åpne AnyTranslator og aktivere abonnementet.",
    ],
    resendSummary: "Send en ny aktiveringslenke til e-postadressen fra betalingen.",
    paymentPending: "Venter på betalingsbekreftelse. Har du betalt, oppdater tilgangen nedenfor.",
  },
  sv: {
    sectionTitle: "Koppla appen",
    bindSteps: [
      "Tryck på Logga in under Konto i AnyTranslator.",
      "Logga in i webbläsaren med prenumerationens e-postadress och den 6-siffriga koden du fick där.",
      "Godkänn anslutningen om koderna stämmer.",
    ],
    activationSteps: [
      "Öppna aktiveringsmejlet som skickades till din betalningsadress.",
      "Tryck på länken för att öppna AnyTranslator och aktivera prenumerationen.",
    ],
    resendSummary: "Skicka en ny aktiveringslänk till e-postadressen från betalningen.",
    paymentPending: "Betalning väntar på bekräftelse. Redan betalat? Uppdatera din åtkomst nedan.",
  },
  "zh-cn": {
    sectionTitle: "关联应用",
    bindSteps: [
      "在 AnyTranslator 的「账户」中点按「登录」。",
      "在浏览器用订阅邮箱和发来的 6 位验证码登录。",
      "代码一致即可批准关联。",
    ],
    activationSteps: [
      "打开付款邮箱中的激活邮件。",
      "点按链接，打开 AnyTranslator 并激活订阅。",
    ],
    resendSummary: "向付款邮箱发送新激活链接。",
    paymentPending: "等待付款确认。若已付款，请在下方刷新权限。",
  },
  "zh-tw": {
    sectionTitle: "連結 App",
    bindSteps: [
      "在 AnyTranslator 的「帳號」點選「登入」。",
      "在瀏覽器用訂閱信箱和收到的 6 位數驗證碼登入。",
      "代碼相符後，核准連結。",
    ],
    activationSteps: [
      "打開付款信箱的啟用信。",
      "點連結開啟 AnyTranslator 並啟用訂閱。",
    ],
    resendSummary: "將新啟用連結寄到付款信箱。",
    paymentPending: "等待付款確認。已付款可在下方更新使用權限。",
  },
  id: {
    sectionTitle: "Hubungkan aplikasi",
    bindSteps: [
      "Di AnyTranslator, buka Akun dan ketuk Masuk.",
      "Masuk di browser dengan email langganan dan kode 6 digit yang dikirim ke sana.",
      "Setujui koneksi jika kodenya cocok.",
    ],
    activationSteps: [
      "Buka email aktivasi yang dikirim ke alamat pembayaran.",
      "Ketuk tautan untuk membuka AnyTranslator dan mengaktifkan langganan.",
    ],
    resendSummary: "Kirim tautan aktivasi baru ke email pembayaran.",
    paymentPending: "Menunggu konfirmasi pembayaran. Jika sudah bayar, perbarui akses di bawah.",
  },
  vi: {
    sectionTitle: "Liên kết ứng dụng",
    bindSteps: [
      "Trong AnyTranslator, vào Tài khoản rồi chạm Đăng nhập.",
      "Trên trình duyệt, đăng nhập bằng email đăng ký và mã 6 số nhận qua email đó.",
      "Chấp thuận liên kết nếu mã trùng khớp.",
    ],
    activationSteps: [
      "Mở thư kích hoạt gửi đến email thanh toán.",
      "Chạm liên kết để mở AnyTranslator và kích hoạt gói đăng ký.",
    ],
    resendSummary: "Gửi liên kết kích hoạt mới đến email thanh toán.",
    paymentPending: "Chờ xác nhận thanh toán. Nếu đã thanh toán, làm mới quyền truy cập bên dưới.",
  },
  th: {
    sectionTitle: "เชื่อมโยงแอป",
    bindSteps: [
      "ใน AnyTranslator ให้แตะเข้าสู่ระบบในหน้าบัญชี",
      "เข้าสู่ระบบในเบราว์เซอร์ด้วยอีเมลที่ใช้สมัครและรหัส 6 หลักที่ส่งไปยังอีเมลนั้น",
      "อนุมัติการเชื่อมโยงเมื่อรหัสตรงกัน",
    ],
    activationSteps: [
      "เปิดอีเมลเปิดใช้งานที่ส่งไปยังอีเมลที่ใช้ชำระเงิน",
      "แตะลิงก์เพื่อเปิด AnyTranslator และเปิดใช้งานการสมัครสมาชิก",
    ],
    resendSummary: "ส่งลิงก์เปิดใช้งานใหม่ไปยังอีเมลที่ใช้ชำระเงิน",
    paymentPending: "รอยืนยันการชำระเงิน หากชำระแล้ว ให้รีเฟรชสิทธิ์ด้านล่าง",
  },
  ru: {
    sectionTitle: "Подключить приложение",
    bindSteps: [
      "В AnyTranslator нажмите «Войти» в разделе «Аккаунт».",
      "Войдите в браузере с почтой подписки и полученным на неё 6-значным кодом.",
      "Подтвердите подключение, если коды совпадают.",
    ],
    activationSteps: [
      "Откройте письмо активации в почте, указанной при оплате.",
      "Нажмите на ссылку, чтобы открыть AnyTranslator и активировать подписку.",
    ],
    resendSummary: "Отправьте новую ссылку активации на почту, указанную при оплате.",
    paymentPending: "Ждём подтверждения оплаты. Уже оплатили? Обновите доступ ниже.",
  },
  uk: {
    sectionTitle: "Підключити застосунок",
    bindSteps: [
      "У розділі «Обліковий запис» в AnyTranslator торкніться «Увійти».",
      "Увійдіть у браузері з поштою підписки та шестизначним кодом, надісланим туди.",
      "Підтвердьте підключення, якщо коди збігаються.",
    ],
    activationSteps: [
      "Відкрийте лист активації в пошті, вказаній під час оплати.",
      "Торкніться посилання, щоб відкрити AnyTranslator й активувати підписку.",
    ],
    resendSummary: "Надішліть нове посилання активації на пошту, вказану під час оплати.",
    paymentPending: "Чекаємо підтвердження оплати. Якщо вже оплатили, оновіть доступ нижче.",
  },
} satisfies Record<keyof typeof creemCopy, DeliveryCopy>;
