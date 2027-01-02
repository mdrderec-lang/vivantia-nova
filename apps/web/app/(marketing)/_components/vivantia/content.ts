/**
 * VIVANTIA NOVA homepage content — English + Arabic.
 *
 * Copy rules (master prompt): no invented history, customers, licences,
 * certifications, statistics, services, or contact details. Anything the
 * founder has not supplied is marked REQUIRED. Division descriptions state
 * intended direction only; Medical must not imply licensed clinical services.
 */
export type Locale = 'en' | 'ar';

export const content = {
  en: {
    dir: 'ltr',
    skipToContent: 'Skip to content',
    brandTagline: 'Corporate Group',
    nav: {
      home: 'Home',
      about: 'About',
      divisions: 'Our Divisions',
      contact: 'Contact',
      careers: 'Careers',
      contactUs: 'Contact Us',
      openMenu: 'Open menu',
      closeMenu: 'Close menu',
      primaryLabel: 'Primary navigation',
      switchTo: 'العربية',
      switchLabel: 'Switch language to Arabic',
      themeLabel: 'Toggle colour theme',
    },
    hero: {
      eyebrow: 'VIVANTIA NOVA',
      title: 'Building Connections. Delivering Progress.',
      body: 'VIVANTIA NOVA brings together diverse business capabilities across logistics, medical, construction, and contracts, with a vision focused on creating meaningful value and lasting partnerships.',
      primaryCta: 'Explore Our Divisions',
      secondaryCta: 'Contact Our Team',
      logoAlt: 'VIVANTIA NOVA official gold emblem',
      divisionListLabel: 'Our four intended divisions',
    },
    intro: {
      eyebrow: 'About',
      title: 'Introducing VIVANTIA NOVA',
      body: [
        'VIVANTIA NOVA is being built as a multi-division corporate platform, bringing four intended business directions together under one identity and one standard of professionalism.',
        'Each division is intended to develop with its own focus, while sharing a common commitment to clear communication, dependable partnerships, and long-term value. Detailed information about each division will be published as it is confirmed.',
      ],
      note: 'Company profile, registration details, and leadership information: REQUIRED from the founder before publication.',
    },
    divisions: {
      eyebrow: 'Our Divisions',
      title: 'Four divisions. One corporate identity.',
      body: 'The divisions below describe intended business directions. Specific services, licences, and projects will be announced only once confirmed.',
      explore: 'Explore',
      exploreLabel: (name: string) => `Explore — ${name} division`,
      items: [
        {
          id: 'logistics',
          name: 'Logistics',
          description:
            'The intended logistics direction of VIVANTIA NOVA, focused on the movement and coordination of goods and the supply chains that support them.',
        },
        {
          id: 'medical',
          name: 'Medical',
          description:
            'The intended medical direction of VIVANTIA NOVA, focused on healthcare-related business opportunities. This does not represent licensed clinical or medical services.',
        },
        {
          id: 'construction',
          name: 'Construction',
          description:
            'The intended construction direction of VIVANTIA NOVA, focused on building, infrastructure, and the engineering environments that deliver them.',
        },
        {
          id: 'contracts',
          name: 'Contracts',
          description:
            'The intended contracts direction of VIVANTIA NOVA, focused on corporate agreements, procurement, and commercial relationships.',
        },
      ],
    },
    why: {
      eyebrow: 'Why VIVANTIA NOVA',
      title: 'Principles we are building on',
      body: 'These are the brand principles guiding how VIVANTIA NOVA intends to work — stated as commitments and aspirations, not as performance claims.',
      items: [
        {
          title: 'Integrated Business Vision',
          description:
            'Four divisions developed under one identity, so opportunities can be considered as part of a connected whole.',
        },
        {
          title: 'Professional Partnerships',
          description:
            'A focus on clear agreements, honest communication, and relationships designed to last beyond a single transaction.',
        },
        {
          title: 'Operational Focus',
          description:
            'Attention to planning, coordination, and follow-through in every engagement we take on.',
        },
        {
          title: 'Sustainable Growth',
          description:
            'Growth pursued responsibly, with decisions weighed for their long-term value to partners and communities.',
        },
      ],
    },
    vision: {
      eyebrow: 'Our Vision',
      title: 'One Vision. Multiple Opportunities.',
      body: 'Logistics, medical, construction, and contracts — four directions connected by a single ambition: to build a credible corporate platform that partners can grow with.',
    },
    contact: {
      eyebrow: 'Contact',
      title: "Let's Build What's Next.",
      body: 'Connect with VIVANTIA NOVA to discuss opportunities, partnerships, and business enquiries.',
      cta: 'Contact Our Team',
      placeholdersTitle: 'Contact details to be confirmed',
      emailLabel: 'Email',
      phoneLabel: 'Phone',
      addressLabel: 'Address',
      required: 'REQUIRED — to be provided by the founder',
      note: 'No contact channel is published yet. Verified details will replace these placeholders before launch.',
    },
    faq: {
      title: 'Frequently Asked Questions',
      subtitle:
        'What is confirmed about VIVANTIA NOVA so far — and what is still to be announced.',
      items: [
        {
          question: 'What is VIVANTIA NOVA?',
          answer:
            'A multi-division corporate platform being built across four intended directions: logistics, medical, construction, and contracts.',
        },
        {
          question: 'Which services are available today?',
          answer:
            'Specific services, licences, and projects have not been announced yet. They will be published only once confirmed — nothing on this site should be read as a confirmed service offering.',
        },
        {
          question: 'Does the Medical division provide clinical services?',
          answer:
            'No. The medical direction concerns healthcare-related business opportunities and does not represent licensed clinical or medical services.',
        },
        {
          question: 'How can I contact VIVANTIA NOVA?',
          answer:
            'Verified contact details are REQUIRED from the founder and will be published here before launch. No contact channel is published yet.',
        },
      ],
      contactCta: 'Contact details',
    },
    legalPlaceholder: {
      privacyTitle: 'Privacy Policy',
      termsTitle: 'Terms of Service',
      cookieTitle: 'Cookie Policy',
      body: 'This page is a placeholder. The final legal text for VIVANTIA NOVA is REQUIRED from the founder (with legal review) before launch, and no policy should be inferred from this placeholder.',
      backHome: 'Back to homepage',
    },
    footer: {
      description:
        'A multi-division corporate platform being built across logistics, medical, construction, and contracts.',
      navHeading: 'Navigation',
      divisionsHeading: 'Our Divisions',
      contactHeading: 'Contact',
      legalHeading: 'Legal',
      privacy: 'Privacy Policy',
      terms: 'Terms of Service',
      legalNote: 'Placeholder — final legal text REQUIRED before launch.',
      copyright: (year: number) =>
        `© ${year} VIVANTIA NOVA. All rights reserved.`,
      registration: 'Registration details: REQUIRED',
    },
  },
  ar: {
    dir: 'rtl',
    skipToContent: 'تخطَّ إلى المحتوى',
    brandTagline: 'مجموعة شركات',
    nav: {
      home: 'الرئيسية',
      about: 'من نحن',
      divisions: 'قطاعاتنا',
      contact: 'تواصل معنا',
      careers: 'الوظائف',
      contactUs: 'تواصل معنا',
      openMenu: 'فتح القائمة',
      closeMenu: 'إغلاق القائمة',
      primaryLabel: 'التنقل الرئيسي',
      switchTo: 'English',
      switchLabel: 'التبديل إلى اللغة الإنجليزية',
      themeLabel: 'تبديل المظهر اللوني',
    },
    hero: {
      eyebrow: 'فيفانتيا نوفا',
      title: 'نبني الروابط. ونصنع التقدم.',
      body: 'تجمع فيفانتيا نوفا قدرات أعمال متنوعة في مجالات الخدمات اللوجستية والطبية والإنشاءات والعقود، برؤية تركز على خلق قيمة حقيقية وبناء شراكات مستدامة.',
      primaryCta: 'استكشف قطاعاتنا',
      secondaryCta: 'تواصل مع فريقنا',
      logoAlt: 'الشعار الذهبي الرسمي لفيفانتيا نوفا',
      divisionListLabel: 'قطاعاتنا الأربعة المستهدفة',
    },
    intro: {
      eyebrow: 'من نحن',
      title: 'نتعرف على فيفانتيا نوفا',
      body: [
        'تُبنى فيفانتيا نوفا كمنصة أعمال متعددة القطاعات، تجمع أربعة توجهات أعمال مستهدفة تحت هوية واحدة ومعيار واحد من الاحترافية.',
        'من المستهدف أن يتطور كل قطاع بتركيزه الخاص، مع التزام مشترك بالتواصل الواضح والشراكات الموثوقة والقيمة طويلة الأمد. وستُنشر المعلومات التفصيلية عن كل قطاع فور تأكيدها.',
      ],
      note: 'الملف التعريفي للشركة وبيانات التسجيل ومعلومات القيادة: مطلوبة (REQUIRED) من المؤسس قبل النشر.',
    },
    divisions: {
      eyebrow: 'قطاعاتنا',
      title: 'أربعة قطاعات. هوية مؤسسية واحدة.',
      body: 'تصف القطاعات التالية توجهات أعمال مستهدفة. وسيُعلن عن الخدمات والتراخيص والمشاريع المحددة فقط بعد تأكيدها.',
      explore: 'استكشف',
      exploreLabel: (name: string) => `استكشف — قطاع ${name}`,
      items: [
        {
          id: 'logistics',
          name: 'الخدمات اللوجستية',
          description:
            'التوجه اللوجستي المستهدف لفيفانتيا نوفا، ويركز على نقل البضائع وتنسيقها وسلاسل الإمداد الداعمة لها.',
        },
        {
          id: 'medical',
          name: 'القطاع الطبي',
          description:
            'التوجه الطبي المستهدف لفيفانتيا نوفا، ويركز على فرص الأعمال المرتبطة بالرعاية الصحية. ولا يمثل هذا خدمات سريرية أو طبية مرخصة.',
        },
        {
          id: 'construction',
          name: 'الإنشاءات',
          description:
            'توجه الإنشاءات المستهدف لفيفانتيا نوفا، ويركز على البناء والبنية التحتية والبيئات الهندسية التي تنفذها.',
        },
        {
          id: 'contracts',
          name: 'العقود',
          description:
            'توجه العقود المستهدف لفيفانتيا نوفا، ويركز على الاتفاقيات المؤسسية والمشتريات والعلاقات التجارية.',
        },
      ],
    },
    why: {
      eyebrow: 'لماذا فيفانتيا نوفا',
      title: 'مبادئ نبني عليها',
      body: 'هذه هي المبادئ التي توجه أسلوب عمل فيفانتيا نوفا المستهدف — وهي التزامات وتطلعات، وليست ادعاءات أداء.',
      items: [
        {
          title: 'رؤية أعمال متكاملة',
          description:
            'أربعة قطاعات تُطوَّر تحت هوية واحدة، بحيث تُدرس الفرص كجزء من منظومة مترابطة.',
        },
        {
          title: 'شراكات احترافية',
          description:
            'تركيز على الاتفاقيات الواضحة والتواصل الصادق وعلاقات مصممة للاستمرار بعد انتهاء أي تعامل واحد.',
        },
        {
          title: 'تركيز تشغيلي',
          description: 'اهتمام بالتخطيط والتنسيق والمتابعة في كل عمل نتولاه.',
        },
        {
          title: 'نمو مستدام',
          description:
            'نمو يُسعى إليه بمسؤولية، مع وزن القرارات بقيمتها طويلة الأمد للشركاء والمجتمعات.',
        },
      ],
    },
    vision: {
      eyebrow: 'رؤيتنا',
      title: 'رؤية واحدة. فرص متعددة.',
      body: 'الخدمات اللوجستية والطبية والإنشاءات والعقود — أربعة توجهات يربطها طموح واحد: بناء منصة مؤسسية موثوقة يمكن للشركاء النمو معها.',
    },
    contact: {
      eyebrow: 'تواصل معنا',
      title: 'لنبنِ ما هو قادم.',
      body: 'تواصل مع فيفانتيا نوفا لمناقشة الفرص والشراكات واستفسارات الأعمال.',
      cta: 'تواصل مع فريقنا',
      placeholdersTitle: 'بيانات تواصل بانتظار التأكيد',
      emailLabel: 'البريد الإلكتروني',
      phoneLabel: 'الهاتف',
      addressLabel: 'العنوان',
      required: 'مطلوب (REQUIRED) — يقدمه المؤسس',
      note: 'لم تُنشر أي قناة تواصل بعد. وستحل البيانات الموثقة محل هذه العناصر قبل الإطلاق.',
    },
    faq: {
      title: 'الأسئلة الشائعة',
      subtitle: 'ما هو مؤكد عن فيفانتيا نوفا حتى الآن — وما لم يُعلن عنه بعد.',
      items: [
        {
          question: 'ما هي فيفانتيا نوفا؟',
          answer:
            'منصة أعمال متعددة القطاعات تُبنى في أربعة توجهات مستهدفة: الخدمات اللوجستية والطبية والإنشاءات والعقود.',
        },
        {
          question: 'ما الخدمات المتاحة اليوم؟',
          answer:
            'لم يُعلن بعد عن خدمات أو تراخيص أو مشاريع محددة. وستُنشر فقط بعد تأكيدها — ولا ينبغي اعتبار أي محتوى في هذا الموقع عرض خدمة مؤكداً.',
        },
        {
          question: 'هل يقدم القطاع الطبي خدمات سريرية؟',
          answer:
            'لا. يركز التوجه الطبي على فرص الأعمال المرتبطة بالرعاية الصحية، ولا يمثل خدمات سريرية أو طبية مرخصة.',
        },
        {
          question: 'كيف يمكنني التواصل مع فيفانتيا نوفا؟',
          answer:
            'بيانات التواصل الموثقة مطلوبة (REQUIRED) من المؤسس وستُنشر هنا قبل الإطلاق. ولم تُنشر أي قناة تواصل بعد.',
        },
      ],
      contactCta: 'بيانات التواصل',
    },
    legalPlaceholder: {
      privacyTitle: 'سياسة الخصوصية',
      termsTitle: 'شروط الخدمة',
      cookieTitle: 'سياسة ملفات تعريف الارتباط',
      body: 'هذه الصفحة عنصر مؤقت. النص القانوني النهائي لفيفانتيا نوفا مطلوب (REQUIRED) من المؤسس (مع مراجعة قانونية) قبل الإطلاق، ولا ينبغي استنتاج أي سياسة من هذا العنصر المؤقت.',
      backHome: 'العودة إلى الصفحة الرئيسية',
    },
    footer: {
      description:
        'منصة أعمال متعددة القطاعات تُبنى في مجالات الخدمات اللوجستية والطبية والإنشاءات والعقود.',
      navHeading: 'التنقل',
      divisionsHeading: 'قطاعاتنا',
      contactHeading: 'تواصل معنا',
      legalHeading: 'الشؤون القانونية',
      privacy: 'سياسة الخصوصية',
      terms: 'شروط الخدمة',
      legalNote:
        'عنصر مؤقت — النص القانوني النهائي مطلوب (REQUIRED) قبل الإطلاق.',
      copyright: (year: number) =>
        `© ${year} فيفانتيا نوفا. جميع الحقوق محفوظة.`,
      registration: 'بيانات التسجيل: مطلوبة (REQUIRED)',
    },
  },
} as const;

export type VivantiaContent = (typeof content)['en'];
