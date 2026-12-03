/**
 * QR Studio Landing Page — Bilingual switcher (English & Arabic).
 * Zero network calls, zero inline scripts, zero innerHTML.
 */

(function () {
  "use strict";

  const STRINGS = {
    en: {
      page_title: "QR Studio – Free QR Code Generator for Windows, macOS & Linux",
      nav_webapp: "Web App",
      nav_features: "Features",
      nav_how: "How to use",
      nav_download: "Download",
      nav_faq: "FAQ",
      nav_github: "GitHub",
      lang_toggle: "العربية",

      hero_title: "Free QR code generator for Windows, macOS & Linux",
      hero_lead: "Make QR codes for links, Wi-Fi, contacts, WhatsApp, locations and events. Add your colors and logo, check that the code scans, and save it as PNG, SVG or PDF.",
      pill_1: "Free and open source",
      pill_2: "Works offline",
      pill_3: "No ads, no sign-up",
      pill_4: "Codes never expire",
      cta_web: "Use it online (No install)",
      cta_download: "Download desktop app",
      cta_github: "View on GitHub",
      hero_caption: "Every code on this page was made with QR Studio and opens the project.",

      feat_title: "Everything a QR code maker needs",
      feat_sub: "One small app — or right in your browser. Nothing to sign up for, nothing uploaded.",
      f1_t: "10 code types",
      f1_p: "Link, text, Wi-Fi, vCard contact, email, SMS, phone call, WhatsApp, location and calendar event.",
      f2_t: "Your design",
      f2_p: "6 ready styles, gradients, 7 dot shapes, 4 corner shapes, your colors and a transparent background.",
      f3_t: "QR code with logo",
      f3_p: "Put your logo in the middle. Error correction rises to H by itself so the code still scans.",
      f4_t: "Checked for you",
      f4_p: "The app scans every code it makes and shows ✓ Ready to use. It warns about low contrast.",
      f5_t: "Print-ready export",
      f5_p: "PNG at 300 dpi, true vector SVG, PDF, JPG, WEBP and BMP, from 256 to 4096 px.",
      f6_t: "Batch QR codes",
      f6_p: "Hundreds of codes at once from a list or a .txt or .csv file, all in your design.",
      f7_t: "QR scanner",
      f7_p: "Read QR codes from an image, screenshot or camera, then copy, open or edit them.",
      f8_t: "Arabic and English",
      f8_p: "The interface follows your language with full RTL support. Light and dark themes.",
      f9_t: "100% Private",
      f9_p: "Runs locally on your device or browser. Wi-Fi passwords and data never touch a server.",

      styles_title: "Styles",
      styles_sub: "Classic, Ocean, Sunset, Forest, Royal and Ink, plus a logo, a caption and a frame.",

      how_title: "How to make a QR code",
      how_sub: "It takes less than a minute.",
      how_1: "Open the Web App or download QR Studio for Windows, macOS or Linux.",
      how_2: "On New code, pick what the code is for: a link, Wi-Fi, a contact, WhatsApp…",
      how_3: "Type the details. The preview updates live as you type.",
      how_4: "Pick a style, or choose your own colors and add your logo.",
      how_5: "When you see ✓ Ready to use, click Download.",
      how_guide_prefix: "Every option is explained in the ",
      how_guide_link: "user guide",

      dl_title: "Direct Download",
      dl_sub: "Free for personal and commercial use. Click any button to download directly.",
      th_system: "System",
      th_file: "Direct Download",
      th_notes: "First launch",
      os_win: "Windows 10 / 11",
      os_mac_arm: "macOS (Apple Silicon)",
      os_mac_intel: "macOS (Intel)",
      os_linux: "Linux (x86_64)",
      btn_dl_win: "Download .exe",
      btn_dl_mac_arm: "Download arm64 .dmg",
      btn_dl_mac_intel: "Download x86_64 .dmg",
      btn_dl_linux: "Download .tar.gz",
      note_win: "One file, no install. SmartScreen: More info → Run anyway",
      note_mac: "Open the disk image, drag to Applications. Right-click → Open",
      note_linux: "Extract archive and run ./QR-Studio (standalone binary, no Python needed)",
      dl_all_releases: "View all releases & checksums on GitHub",

      faq_title: "Questions",
      q1: "Is QR Studio really free?",
      a1: "Yes. It is open source under the MIT license, with no ads, no account and no paid plan.",
      q2: "Do the QR codes expire?",
      a2: "No. QR Studio makes static codes. The content is stored inside the code, so nothing depends on a server.",
      q3: "Can I use the codes for business, menus or print?",
      a3: "Yes, with no limits. For print, export SVG or PDF so the code stays sharp at any size.",
      q4: "Can I make a Wi-Fi QR code?",
      a4: "Yes. Enter the network name and password, and guests join by scanning, without typing.",
      q5: "Does the web version store my data?",
      a5: "Never. Everything runs 100% locally in your browser with zero server calls (enforced by Content-Security-Policy: connect-src 'none').",

      footer_license: "QR Studio is free software under the ",
      footer_mit: "MIT License",
      footer_issue: "Report a problem",
      footer_guide: "User guide",
    },
    ar: {
      page_title: "QR Studio – مولّد رموز QR مجاني لويندوز وماك ولينكس والويب",
      nav_webapp: "نسخة الويب",
      nav_features: "المميزات",
      nav_how: "طريقة الاستخدام",
      nav_download: "التحميل",
      nav_faq: "الأسئلة الشائعة",
      nav_github: "GitHub",
      lang_toggle: "English",

      hero_title: "مولّد رموز QR مجاني لويندوز وماك ولينكس",
      hero_lead: "أنشئ رموز QR للروابط والواي فاي وجهات الاتصال وواتساب والمواقع والأحداث. أضف ألوانك وشعارك، تأكد من إمكانية المسح، واحفظه بصيغة PNG أو SVG أو PDF.",
      pill_1: "مجاني ومفتوح المصدر",
      pill_2: "يعمل بدون إنترنت",
      pill_3: "بلا إعلانات ولا تسجيل",
      pill_4: "رموز لا تنتهي صلاحيتها",
      cta_web: "استخدمه أونلاين (بدون تثبيت)",
      cta_download: "تحميل تطبيق الحاسوب",
      cta_github: "المصدر على GitHub",
      hero_caption: "كل رمز QR في هذه الصفحة تم إنشاؤه باستخدام QR Studio ويفتح رابط المشروع.",

      feat_title: "كل ما تحتاجه لإنشاء رموز QR احترافية",
      feat_sub: "تطبيق خفيف على جهازك أو مباشرة داخل متصفحك. بدون حساب، وبدون رفع أي بيانات لأي سيرفر.",
      f1_t: "10 أنواع من الرموز",
      f1_p: "رابط، نص، واي فاي، جهة اتصال (vCard)، بريد إلكتروني، SMS، اتصال، واتساب، موقع، وحدث تقويم.",
      f2_t: "تصميمك الخاص",
      f2_p: "6 قوالب جاهزة، تدرجات لونية، 7 أشكال للنقاط، 4 أشكال للزوايا، ألوانك الخاصة، وخلفية شفافة.",
      f3_t: "رمز QR مع شعارك",
      f3_p: "أضف شعارك في المنتصف. يرفع التطبيق تصحيح الأخطاء تلقائياً إلى H حتى يبقى الرمز قابلاً للمسح.",
      f4_t: "فحص تلقائي للجودة",
      f4_p: "يفحص التطبيق الرمز للتأكد من صلاحيته للمسح ويحذّرك تلقائياً عند ضعف التباين اللوني.",
      f5_t: "تصدير جاهز للطباعة",
      f5_p: "PNG بدقة 300 dpi، و SVG فيكتور حقيقي، و PDF و JPG و WEBP بدقة تصل إلى 4096 بكسل.",
      f6_t: "إنشاء رموز متعددة",
      f6_p: "أنشئ مئات الرموز دفعة واحدة من قائمة أو ملف .txt أو .csv بنفس تصميمك داخل ملف ZIP.",
      f7_t: "قارئ رموز QR",
      f7_p: "اقرأ رموز QR من صورة أو لقطة شاشة أو الكاميرا، ثم انسخ المحتوى أو افتحه أو عدّله.",
      f8_t: "عربي وإنجليزي",
      f8_p: "واجهة كاملة بالعربية والإنجليزية مع دعم كامل لاتجاه RTL والوضعين الفاتح والداكن.",
      f9_t: "خصوصية 100%",
      f9_p: "يعمل بالكامل على جهازك أو داخل متصفحك. كلمات سر الواي فاي وبياناتك لا تغادر جهازك أبداً.",

      styles_title: "القوالب والتصاميم",
      styles_sub: "كلاسيكي، محيط، غروب، غابة، ملكي، وحبر — مع إمكانية إضافة شعار ونص وإطار.",

      how_title: "كيف تنشئ رمز QR؟",
      how_sub: "العملية تستغرق أقل من دقيقة.",
      how_1: "افتح نسخة الويب مباشرة أو حمّل QR Studio لويندوز أو ماك أو لينكس.",
      how_2: "من «رمز جديد» اختر نوع الرمز: رابط، واي فاي، جهة اتصال، واتساب…",
      how_3: "أدخل التفاصيل، وستظهر المعاينة المباشرة فوراً أثناء الكتابة.",
      how_4: "اختر قالباً جاهزاً أو خصّص الألوان وأضف شعارك.",
      how_5: "عند ظهور «✓ جاهز للمسح»، اضغط تحميل.",
      how_guide_prefix: "كل الخيارات مشروحة بالتفصيل في ",
      how_guide_link: "دليل الاستخدام",

      dl_title: "التحميل المباشر",
      dl_sub: "مجاني للاستخدام الشخصي والتجاري. اضغط على أي زر للتحميل المباشر فوراً.",
      th_system: "النظام",
      th_file: "تحميل مباشر",
      th_notes: "التشغيل الأول",
      os_win: "ويندوز 10 / 11",
      os_mac_arm: "ماك (Apple Silicon M1/M2/M3/M4)",
      os_mac_intel: "ماك (Intel)",
      os_linux: "لينكس (x86_64)",
      btn_dl_win: "تحميل .exe",
      btn_dl_mac_arm: "تحميل arm64 .dmg",
      btn_dl_mac_intel: "تحميل x86_64 .dmg",
      btn_dl_linux: "تحميل .tar.gz",
      note_win: "ملف واحد بدون تثبيت. في SmartScreen اختر: More info ← Run anyway",
      note_mac: "افتح الملف واسحب التطبيق إلى Applications. كلك يمين ← Open",
      note_linux: "فك الضغط وشغّل ./QR-Studio (يعمل مباشرة بدون الحاجة لتثبيت Python)",
      dl_all_releases: "عرض جميع الإصدارات على GitHub",

      faq_title: "الأسئلة الشائعة",
      q1: "هل QR Studio مجاني فعلاً؟",
      a1: "نعم، البرنامج مجاني ومفتوح المصدر برخصة MIT بدون إعلانات أو حسابات أو خطط مدفوعة.",
      q2: "هل تنتهي صلاحية رموز QR؟",
      a2: "لا أبداً. QR Studio ينشئ رموزاً ثابتة (Static) يُحفظ المحتوى داخلها مباشرة ولا تعتمد على أي سيرفر.",
      q3: "هل يمكنني استخدام الرموز للمطاعم والطباعة والأعمال التجارية؟",
      a3: "نعم بدون أي قيود. للطباعة يُفضل التصدير بصيغة SVG أو PDF للحفاظ على أعلى دقة بأي حجم.",
      q4: "هل يمكنني عمل رمز QR لشبكة الواي فاي؟",
      a4: "نعم، أدخل اسم الشبكة وكلمة المرور، وسيتمكن الضيوف من الاتصال بمجرد المسح بدون كتابة كلمة السر.",
      q5: "هل نسخة الويب تخزّن بياناتي؟",
      a5: "أبداً. كل شيء يعمل 100% داخل متصفحك بدون أي اتصال بأي سيرفر (ومحمي بسياسة Content-Security-Policy: connect-src 'none').",

      footer_license: "QR Studio برنامج مجاني ومفتوح المصدر برخصة ",
      footer_mit: "MIT License",
      footer_issue: "الإبلاغ عن مشكلة",
      footer_guide: "دليل الاستخدام",
    },
  };

  function detectLang() {
    const q = (new URLSearchParams(window.location.search).get("lang") || "").toLowerCase();
    if (q === "ar" || q === "en") return q;
    return (navigator.language || "en").toLowerCase().startsWith("ar") ? "ar" : "en";
  }

  let currentLang = detectLang();

  function applyLang(lang) {
    currentLang = lang;
    const dict = STRINGS[lang] || STRINGS.en;
    const isAr = lang === "ar";

    document.documentElement.lang = lang;
    document.documentElement.dir = isAr ? "rtl" : "ltr";
    document.title = dict.page_title;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (dict[key]) el.textContent = dict[key];
    });

    const appHref = isAr ? "./app/?lang=ar" : "./app/";
    document.querySelectorAll("[data-app-link]").forEach((a) => {
      a.setAttribute("href", appHref);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    applyLang(currentLang);
    const btn = document.getElementById("langBtn");
    if (btn) {
      btn.addEventListener("click", () => {
        applyLang(currentLang === "ar" ? "en" : "ar");
      });
    }
  });
})();
