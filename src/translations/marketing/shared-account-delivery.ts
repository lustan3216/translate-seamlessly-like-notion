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
      "In AnyTranslator, open Account and tap Sign in.",
      "In your browser, sign in with your subscription email and the 6-digit code sent to that address.",
      "Approve the connection if the codes match.",
    ],
    activationSteps: [
      "Open the activation email in the inbox you used to pay.",
      "Tap the link to open AnyTranslator and activate your subscription.",
    ],
    resendSummary: "Send a new activation link to your payment email.",
    paymentPending: "We’re still waiting for payment confirmation. If you completed checkout, refresh your access below.",
  },
  ko: {
    sectionTitle: "앱 연결",
    bindSteps: [
      "AnyTranslator에서 계정 화면을 열고 로그인을 탭하세요.",
      "브라우저에서 구독할 때 사용한 이메일 주소와 그 주소로 받은 6자리 인증 코드로 로그인하세요.",
      "코드가 일치하면 연결을 승인하세요.",
    ],
    activationSteps: [
      "결제할 때 사용한 이메일의 받은편지함에서 활성화 메일을 여세요.",
      "링크를 누르면 AnyTranslator가 열리고 구독이 활성화됩니다.",
    ],
    resendSummary: "결제할 때 사용한 이메일로 새 활성화 링크를 보내세요.",
    paymentPending: "결제 확인을 기다리는 중입니다. 결제를 마쳤다면 아래에서 이용 권한을 새로고침하세요.",
  },
  ja: {
    sectionTitle: "アプリを連携",
    bindSteps: [
      "AnyTranslator のアカウント画面を開き、ログインをタップします。",
      "ブラウザーで、申し込み時のメールアドレスと、そのアドレスに届く6桁の認証コードでログインします。",
      "コードが一致したら連携を承認します。",
    ],
    activationSteps: [
      "お支払い時に使ったメールアドレスの受信トレイで、有効化メールを開きます。",
      "リンクをタップすると、AnyTranslator が開いてサブスクリプションが有効になります。",
    ],
    resendSummary: "お支払い時に使ったメールアドレスに新しい有効化リンクを送信します。",
    paymentPending: "決済の確認を待っています。お支払い済みの場合は、下のボタンで利用状況を更新してください。",
  },
  fr: {
    sectionTitle: "Associer l’app",
    bindSteps: [
      "Dans AnyTranslator, ouvrez Compte et touchez Se connecter.",
      "Dans le navigateur, connectez-vous avec l’adresse e-mail de votre abonnement et le code à 6 chiffres reçu à cette adresse.",
      "Si les codes correspondent, approuvez la connexion.",
    ],
    activationSteps: [
      "Ouvrez l’e-mail d’activation dans la boîte de réception de l’adresse utilisée lors du paiement.",
      "Touchez le lien pour ouvrir AnyTranslator et activer votre abonnement.",
    ],
    resendSummary: "Envoyez un nouveau lien d’activation à l’adresse utilisée pour le paiement.",
    paymentPending: "Nous attendons la confirmation du paiement. Si vous avez terminé le paiement, actualisez votre accès ci-dessous.",
  },
  de: {
    sectionTitle: "App verbinden",
    bindSteps: [
      "Öffne in AnyTranslator den Bereich Konto und tippe auf Anmelden.",
      "Melde dich im Browser mit der E-Mail-Adresse deines Abos und dem 6-stelligen Bestätigungscode an, den du dort erhalten hast.",
      "Bestätige die Verbindung, wenn die Codes übereinstimmen.",
    ],
    activationSteps: [
      "Öffne die Aktivierungs-E-Mail im Postfach der Adresse, die du beim Bezahlen verwendet hast.",
      "Tippe auf den Link, um AnyTranslator zu öffnen und dein Abo zu aktivieren.",
    ],
    resendSummary: "Sende einen neuen Aktivierungslink an die E-Mail-Adresse, die du beim Bezahlen verwendet hast.",
    paymentPending: "Wir warten auf die Zahlungsbestätigung. Wenn du die Zahlung abgeschlossen hast, aktualisiere deinen Zugriff unten.",
  },
  es: {
    sectionTitle: "Vincular la app",
    bindSteps: [
      "Abre Cuenta en AnyTranslator y toca Iniciar sesión.",
      "En el navegador, inicia sesión con el correo de tu suscripción y el código de 6 dígitos que recibiste en esa dirección.",
      "Aprueba la conexión si los códigos coinciden.",
    ],
    activationSteps: [
      "Abre el correo de activación en la bandeja de entrada del correo que usaste al pagar.",
      "Toca el enlace para abrir AnyTranslator y activar tu suscripción.",
    ],
    resendSummary: "Envía un nuevo enlace de activación al correo que usaste al pagar.",
    paymentPending: "Estamos esperando la confirmación del pago. Si ya has pagado, actualiza tu acceso con el botón de abajo.",
  },
  it: {
    sectionTitle: "Collega l’app",
    bindSteps: [
      "In AnyTranslator, apri Account e tocca Accedi.",
      "Nel browser, accedi con l’e-mail del tuo abbonamento e il codice a 6 cifre inviato a quell’indirizzo.",
      "Conferma il collegamento se i codici corrispondono.",
    ],
    activationSteps: [
      "Apri l’e-mail di attivazione nella casella di posta che hai usato per il pagamento.",
      "Tocca il link per aprire AnyTranslator e attivare il tuo abbonamento.",
    ],
    resendSummary: "Invia un nuovo link di attivazione all’indirizzo usato per il pagamento.",
    paymentPending: "Il pagamento è in attesa di conferma. Se hai completato il pagamento, aggiorna il tuo accesso qui sotto.",
  },
  "pt-br": {
    sectionTitle: "Vincular o app",
    bindSteps: [
      "No AnyTranslator, abra Conta e toque em Entrar.",
      "No navegador, entre com o e-mail da sua assinatura e o código de 6 dígitos enviado a esse endereço.",
      "Aprove a conexão se os códigos coincidirem.",
    ],
    activationSteps: [
      "Abra o e-mail de ativação na caixa de entrada do endereço usado no pagamento.",
      "Toque no link para abrir o AnyTranslator e ativar sua assinatura.",
    ],
    resendSummary: "Envie um novo link de ativação para o e-mail usado no pagamento.",
    paymentPending: "Estamos aguardando a confirmação do pagamento. Se você já pagou, atualize seu acesso abaixo.",
  },
  fi: {
    sectionTitle: "Yhdistä sovellus",
    bindSteps: [
      "Avaa AnyTranslatorissa Tili ja napauta Kirjaudu sisään.",
      "Kirjaudu selaimessa tilauksen sähköpostiosoitteella ja siihen lähetetyllä 6-numeroisella vahvistuskoodilla.",
      "Hyväksy yhdistäminen, jos koodit täsmäävät.",
    ],
    activationSteps: [
      "Avaa aktivointiviesti sen sähköpostin saapuneista viesteistä, jota käytit maksamiseen.",
      "Avaa AnyTranslator napauttamalla linkkiä ja aktivoi tilauksesi.",
    ],
    resendSummary: "Lähetä uusi aktivointilinkki maksussa käyttämääsi sähköpostiosoitteeseen.",
    paymentPending: "Odotamme maksun vahvistusta. Jos olet jo maksanut, päivitä käyttöoikeutesi alla olevalla painikkeella.",
  },
  da: {
    sectionTitle: "Tilknyt appen",
    bindSteps: [
      "Åbn Konto i AnyTranslator, og tryk på Log ind.",
      "Log ind i browseren med e-mailadressen fra dit abonnement og den 6-cifrede bekræftelseskode, der er sendt dertil.",
      "Godkend tilknytningen, hvis koderne matcher.",
    ],
    activationSteps: [
      "Åbn aktiveringsmailen i indbakken for den e-mailadresse, du brugte til betalingen.",
      "Tryk på linket for at åbne AnyTranslator og aktivere dit abonnement.",
    ],
    resendSummary: "Send et nyt aktiveringslink til den e-mailadresse, du brugte til betalingen.",
    paymentPending: "Vi afventer bekræftelse af betalingen. Hvis du har gennemført købet, kan du opdatere din adgang nedenfor.",
  },
  nl: {
    sectionTitle: "App koppelen",
    bindSteps: [
      "Open Account in AnyTranslator en tik op Inloggen.",
      "Log in je browser in met het e-mailadres van je abonnement en de 6-cijferige verificatiecode die je daarop hebt ontvangen.",
      "Bevestig de koppeling als de codes overeenkomen.",
    ],
    activationSteps: [
      "Open de activeringsmail in de inbox van het e-mailadres waarmee je hebt betaald.",
      "Tik op de link om AnyTranslator te openen en je abonnement te activeren.",
    ],
    resendSummary: "Stuur een nieuwe activeringslink naar het e-mailadres waarmee je hebt betaald.",
    paymentPending: "We wachten op de bevestiging van je betaling. Heb je al afgerekend? Vernieuw dan hieronder je toegang.",
  },
  no: {
    sectionTitle: "Koble til appen",
    bindSteps: [
      "Åpne Konto i AnyTranslator, og trykk på Logg inn.",
      "Logg inn i nettleseren med e-postadressen for abonnementet og den 6-sifrede bekreftelseskoden som ble sendt dit.",
      "Godkjenn tilkoblingen hvis kodene stemmer overens.",
    ],
    activationSteps: [
      "Åpne aktiveringsmeldingen i innboksen for e-postadressen du brukte ved betaling.",
      "Trykk på lenken for å åpne AnyTranslator og aktivere abonnementet.",
    ],
    resendSummary: "Send en ny aktiveringslenke til e-postadressen du brukte ved betaling.",
    paymentPending: "Vi venter på betalingsbekreftelsen. Hvis du har fullført betalingen, kan du oppdatere tilgangen din nedenfor.",
  },
  sv: {
    sectionTitle: "Koppla appen",
    bindSteps: [
      "Öppna Konto i AnyTranslator och tryck på Logga in.",
      "Logga in i webbläsaren med e-postadressen för prenumerationen och den 6-siffriga verifieringskod som skickades dit.",
      "Godkänn anslutningen om koderna stämmer överens.",
    ],
    activationSteps: [
      "Öppna aktiveringsmejlet i inkorgen för den e-postadress du använde vid betalningen.",
      "Tryck på länken för att öppna AnyTranslator och aktivera prenumerationen.",
    ],
    resendSummary: "Skicka en ny aktiveringslänk till e-postadressen du använde vid betalningen.",
    paymentPending: "Vi väntar på betalningsbekräftelsen. Om du redan har betalat kan du uppdatera din åtkomst nedan.",
  },
  "zh-cn": {
    sectionTitle: "关联应用",
    bindSteps: [
      "在 AnyTranslator 中打开「账户」，点按「登录」。",
      "在浏览器中使用订阅邮箱和发到该邮箱的 6 位验证码登录。",
      "确认代码一致后，批准关联。",
    ],
    activationSteps: [
      "打开付款邮箱中的激活邮件。",
      "点按邮件中的链接，在 AnyTranslator 中激活订阅。",
    ],
    resendSummary: "将新的激活链接发送到付款时使用的邮箱。",
    paymentPending: "正在等待付款确认。如果你已完成付款，请在下方刷新使用权限。",
  },
  "zh-tw": {
    sectionTitle: "連結 App",
    bindSteps: [
      "在 AnyTranslator 開啟「帳號」，點選「登入」。",
      "在瀏覽器用訂閱信箱和寄到該信箱的 6 位數驗證碼登入。",
      "代碼相符後，核准連結。",
    ],
    activationSteps: [
      "打開付款信箱中的啟用信。",
      "點選信中的連結，在 AnyTranslator 啟用訂閱。",
    ],
    resendSummary: "將新的啟用連結寄到付款時使用的信箱。",
    paymentPending: "正在等待付款確認。如果你已完成付款，請在下方重新整理使用權限。",
  },
  id: {
    sectionTitle: "Hubungkan aplikasi",
    bindSteps: [
      "Buka Akun di AnyTranslator, lalu ketuk Masuk.",
      "Di browser, masuk dengan email langganan Anda dan kode verifikasi 6 digit yang dikirim ke alamat tersebut.",
      "Setujui koneksi jika kodenya cocok.",
    ],
    activationSteps: [
      "Buka email aktivasi di kotak masuk alamat email yang Anda gunakan untuk membayar.",
      "Ketuk tautan untuk membuka AnyTranslator dan mengaktifkan langganan Anda.",
    ],
    resendSummary: "Kirim tautan aktivasi baru ke alamat email yang Anda gunakan untuk membayar.",
    paymentPending: "Kami sedang menunggu konfirmasi pembayaran. Jika pembayaran sudah selesai, perbarui akses Anda di bawah ini.",
  },
  vi: {
    sectionTitle: "Liên kết ứng dụng",
    bindSteps: [
      "Mở mục Tài khoản trong AnyTranslator rồi chạm vào Đăng nhập.",
      "Trên trình duyệt, đăng nhập bằng email đăng ký gói và mã xác minh 6 chữ số được gửi đến địa chỉ đó.",
      "Chấp thuận liên kết nếu mã trùng khớp.",
    ],
    activationSteps: [
      "Mở email kích hoạt trong hộp thư đến của địa chỉ bạn dùng để thanh toán.",
      "Chạm vào liên kết để mở AnyTranslator và kích hoạt gói đăng ký.",
    ],
    resendSummary: "Gửi liên kết kích hoạt mới đến email bạn dùng để thanh toán.",
    paymentPending: "Đang chờ xác nhận thanh toán. Nếu bạn đã thanh toán, hãy làm mới quyền truy cập bên dưới.",
  },
  th: {
    sectionTitle: "เชื่อมโยงแอป",
    bindSteps: [
      "เปิดหน้าบัญชีใน AnyTranslator แล้วแตะเข้าสู่ระบบ",
      "เข้าสู่ระบบในเบราว์เซอร์ด้วยอีเมลที่ใช้สมัครสมาชิกและรหัสยืนยัน 6 หลักที่ส่งไปยังอีเมลนั้น",
      "อนุมัติการเชื่อมโยงเมื่อรหัสตรงกัน",
    ],
    activationSteps: [
      "เปิดอีเมลเปิดใช้งานในกล่องจดหมายของอีเมลที่ใช้ชำระเงิน",
      "แตะลิงก์เพื่อเปิด AnyTranslator และเปิดใช้งานการสมัครสมาชิก",
    ],
    resendSummary: "ส่งลิงก์เปิดใช้งานใหม่ไปยังอีเมลที่ใช้ชำระเงิน",
    paymentPending: "กำลังรอการยืนยันการชำระเงิน หากชำระเงินแล้ว ให้รีเฟรชสิทธิ์การใช้งานด้านล่าง",
  },
  ru: {
    sectionTitle: "Подключить приложение",
    bindSteps: [
      "Откройте раздел «Аккаунт» в AnyTranslator и нажмите «Войти».",
      "Войдите в браузере с адресом электронной почты, указанным при подписке, и 6-значным кодом, отправленным на этот адрес.",
      "Подтвердите подключение, если коды совпадают.",
    ],
    activationSteps: [
      "Откройте письмо для активации в ящике, который указали при оплате.",
      "Нажмите на ссылку, чтобы открыть AnyTranslator и активировать подписку.",
    ],
    resendSummary: "Отправьте новую ссылку для активации на адрес, указанный при оплате.",
    paymentPending: "Ожидаем подтверждения оплаты. Если вы уже оплатили подписку, обновите доступ кнопкой ниже.",
  },
  uk: {
    sectionTitle: "Підключити застосунок",
    bindSteps: [
      "Відкрийте «Обліковий запис» в AnyTranslator і торкніться «Увійти».",
      "Увійдіть у браузері за адресою електронної пошти, на яку оформили підписку, і шестизначним кодом, надісланим на цю адресу.",
      "Підтвердьте підключення, якщо коди збігаються.",
    ],
    activationSteps: [
      "Відкрийте лист для активації у скриньці, яку вказали під час оплати.",
      "Торкніться посилання, щоб відкрити AnyTranslator й активувати підписку.",
    ],
    resendSummary: "Надішліть нове посилання для активації на адресу, вказану під час оплати.",
    paymentPending: "Очікуємо підтвердження оплати. Якщо ви вже оплатили підписку, оновіть доступ нижче.",
  },
} satisfies Record<keyof typeof creemCopy, DeliveryCopy>;
