/**
 * VIVANTIA NOVA public pages content (Phase 8) — English + Arabic.
 *
 * Copy rules (master prompt, kept for these founder-continued extension
 * pages): no invented history, customers, licences, certifications,
 * statistics, services, projects, or contact details. Division pages state
 * intended direction and aspirations only; Medical must not imply licensed
 * clinical services. Anything the founder has not supplied is REQUIRED.
 */
import type { Locale } from './content';

export const divisionIds = [
  'logistics',
  'medical',
  'construction',
  'contracts',
] as const;

export type DivisionId = (typeof divisionIds)[number];

export function isDivisionId(value: string): value is DivisionId {
  return (divisionIds as readonly string[]).includes(value);
}

/** English path -> locale path. Arabic lives under `/ar` (homepage pattern). */
export function localizedPath(locale: Locale, enPath: string): string {
  if (locale === 'en') return enPath;

  return enPath === '/' ? '/ar' : `/ar${enPath}`;
}

/** Current pathname -> the same page in the target locale. */
export function alternateLocalePath(pathname: string, target: Locale): string {
  const enPath =
    pathname === '/ar'
      ? '/'
      : pathname.startsWith('/ar/')
        ? pathname.slice(3)
        : pathname;

  return localizedPath(target, enPath || '/');
}

export const pagesContent = {
  en: {
    divisionPage: {
      eyebrow: 'Our Divisions',
      focusTitle: 'Intended focus areas',
      focusBody:
        'The areas below describe the direction this division is intended to develop in. They are aspirations and planning themes, not confirmed services, licences, or projects.',
      principlesTitle: 'How we intend to work',
      relatedTitle: 'Other divisions',
      contactTitle: "Let's Build What's Next.",
      contactBody:
        'Connect with VIVANTIA NOVA to discuss opportunities, partnerships, and business enquiries.',
      contactCta: 'Contact Our Team',
      backToDivisions: 'All divisions',
    },
    divisions: {
      logistics: {
        metaTitle: 'Logistics Division — VIVANTIA NOVA',
        metaDescription:
          'The intended logistics direction of VIVANTIA NOVA: movement and coordination of goods and the supply chains that support them. Specific services will be announced once confirmed.',
        tagline: 'Moving goods. Coordinating supply chains.',
        intro: [
          'Logistics is one of the four intended business directions of VIVANTIA NOVA, focused on the movement and coordination of goods and the supply chains that support them.',
          'The division is being developed with an operational mindset: clear planning, dependable coordination, and partnerships built for the long term. Specific services, coverage, and projects will be published only once confirmed.',
        ],
        focusAreas: [
          {
            title: 'Goods Movement Coordination',
            description:
              'An intended focus on planning and coordinating the movement of goods reliably and transparently.',
          },
          {
            title: 'Supply Chain Support',
            description:
              'An intended focus on the links around transport — scheduling, handover, and communication between parties.',
          },
          {
            title: 'Fleet and Driver Operations',
            description:
              'An intended focus on well-organised fleet and driver operations, supported by structured management systems.',
          },
          {
            title: 'Partnership Development',
            description:
              'An intended focus on building long-term relationships with businesses that depend on dependable logistics.',
          },
        ],
        note: 'Confirmed logistics services, licences, coverage areas, and projects: REQUIRED from the founder before publication. Nothing on this page is a confirmed service offering.',
      },
      medical: {
        metaTitle: 'Medical Division — VIVANTIA NOVA',
        metaDescription:
          'The intended medical direction of VIVANTIA NOVA, focused on healthcare-related business opportunities. This does not represent licensed clinical or medical services.',
        tagline: 'Healthcare business opportunities, approached responsibly.',
        intro: [
          'The medical direction of VIVANTIA NOVA is focused on healthcare-related business opportunities, explored with a compliance-first mindset.',
          'This division does not represent licensed clinical or medical services, and no healthcare service is offered through this website. Any future activity in this sector would be announced only once properly licensed and confirmed.',
        ],
        focusAreas: [
          {
            title: 'Healthcare Business Opportunities',
            description:
              'An intended focus on identifying responsible business opportunities connected to the healthcare sector.',
          },
          {
            title: 'Facility and Infrastructure Readiness',
            description:
              'An intended focus on the facilities and infrastructure that healthcare environments depend on.',
          },
          {
            title: 'Partnership Exploration',
            description:
              'An intended focus on partnerships with qualified, licensed parties where the sector requires them.',
          },
          {
            title: 'Compliance-First Planning',
            description:
              'An intended focus on planning around regulation and patient safety before any commercial step.',
          },
        ],
        note: 'Important: VIVANTIA NOVA does not provide licensed clinical or medical services. Confirmed scope, licences, and partners for this division: REQUIRED from the founder before publication.',
      },
      construction: {
        metaTitle: 'Construction Division — VIVANTIA NOVA',
        metaDescription:
          'The intended construction direction of VIVANTIA NOVA: building, infrastructure, and the engineering environments that deliver them. Specific services will be announced once confirmed.',
        tagline: 'Building with intent. Delivering with discipline.',
        intro: [
          'Construction is one of the four intended business directions of VIVANTIA NOVA, focused on building, infrastructure, and the engineering environments that deliver them.',
          'The division is being developed around disciplined planning, clear documentation, and a safety-conscious culture. Specific services, classifications, and projects will be published only once confirmed.',
        ],
        focusAreas: [
          {
            title: 'Building Projects Direction',
            description:
              'An intended focus on building work approached with structured planning and clear accountability.',
          },
          {
            title: 'Infrastructure Direction',
            description:
              'An intended focus on infrastructure-related opportunities that support growing communities and industry.',
          },
          {
            title: 'Engineering Coordination',
            description:
              'An intended focus on coordinating the engineering, procurement, and site activities a project depends on.',
          },
          {
            title: 'Quality and Safety Culture',
            description:
              'An intended focus on quality control and site safety as non-negotiable working standards.',
          },
        ],
        note: 'Confirmed construction services, classifications, licences, and projects: REQUIRED from the founder before publication. Nothing on this page is a confirmed service offering.',
      },
      contracts: {
        metaTitle: 'Contracts Division — VIVANTIA NOVA',
        metaDescription:
          'The intended contracts direction of VIVANTIA NOVA: corporate agreements, procurement, and commercial relationships. Specific services will be announced once confirmed.',
        tagline: 'Clear agreements. Stronger commercial relationships.',
        intro: [
          'Contracts is one of the four intended business directions of VIVANTIA NOVA, focused on corporate agreements, procurement, and commercial relationships.',
          'The division is being developed around clarity: well-structured agreements, transparent processes, and relationships designed to last beyond a single transaction. Specific services and engagements will be published only once confirmed.',
        ],
        focusAreas: [
          {
            title: 'Corporate Agreements',
            description:
              'An intended focus on structuring clear, balanced agreements between businesses.',
          },
          {
            title: 'Procurement Direction',
            description:
              'An intended focus on organised procurement processes that support the other divisions and partners.',
          },
          {
            title: 'Commercial Relationships',
            description:
              'An intended focus on building and maintaining dependable commercial relationships over time.',
          },
          {
            title: 'Documentation and Governance',
            description:
              'An intended focus on accurate records, defined responsibilities, and disciplined follow-through.',
          },
        ],
        note: 'Confirmed contracts services, engagements, and partners: REQUIRED from the founder before publication. Nothing on this page is a confirmed service offering.',
      },
    },
    aboutPage: {
      metaTitle: 'About — VIVANTIA NOVA',
      metaDescription:
        'Introducing VIVANTIA NOVA: a multi-division corporate platform being built across logistics, medical, construction, and contracts.',
      eyebrow: 'About',
      title: 'Introducing VIVANTIA NOVA',
      intro: [
        'VIVANTIA NOVA is being built as a multi-division corporate platform, bringing four intended business directions together under one identity and one standard of professionalism.',
        'Each division is intended to develop with its own focus, while sharing a common commitment to clear communication, dependable partnerships, and long-term value. Detailed information about each division will be published as it is confirmed.',
        'We would rather publish less and stand behind every word than fill this page with claims that are not yet confirmed. What you read here is the direction; the confirmed details will follow.',
      ],
      divisionsTitle: 'Four divisions. One corporate identity.',
      divisionsBody:
        'The divisions below describe intended business directions. Specific services, licences, and projects will be announced only once confirmed.',
      placeholdersTitle: 'Company information to be confirmed',
      profileLabel: 'Company profile',
      registrationLabel: 'Registration details',
      leadershipLabel: 'Leadership information',
      historyLabel: 'Company history',
      required: 'REQUIRED — to be provided by the founder',
      contactCta: 'Contact Our Team',
    },
    contactPage: {
      metaTitle: 'Contact — VIVANTIA NOVA',
      metaDescription:
        'Contact VIVANTIA NOVA to discuss opportunities, partnerships, and business enquiries. Verified contact details will be published before launch.',
      eyebrow: 'Contact',
      title: "Let's Build What's Next.",
      body: 'Connect with VIVANTIA NOVA to discuss opportunities, partnerships, and business enquiries.',
      formTitle: 'Send an enquiry',
      formNote:
        'This form is not connected yet. Verified contact details and a delivery channel are REQUIRED from the founder, so nothing you type here is sent or stored.',
      nameLabel: 'Your name',
      namePlaceholder: 'Full name',
      emailLabel: 'Email address',
      emailPlaceholder: 'name@example.com',
      divisionLabel: 'Division of interest',
      divisionGeneral: 'General enquiry',
      messageLabel: 'Message',
      messagePlaceholder: 'How can we help?',
      submit: 'Send enquiry',
      errors: {
        name: 'Please enter your name.',
        email: 'Please enter a valid email address.',
        message: 'Please enter a message of at least 10 characters.',
      },
      noticeTitle: 'Enquiry not sent — channel not connected yet',
      noticeBody:
        'Thank you for preparing your enquiry. It has not been sent or stored, because verified contact details and a delivery channel are still REQUIRED from the founder. Once they are published on this page, this form will be connected.',
      detailsTitle: 'Contact details to be confirmed',
    },
    careersPage: {
      metaTitle: 'Careers — VIVANTIA NOVA',
      metaDescription:
        'Express interest in future driver and operations roles at VIVANTIA NOVA. No open vacancies, salaries, or benefits are announced on this page.',
      eyebrow: 'Careers',
      title: 'Express Your Interest',
      body: 'VIVANTIA NOVA is being built across logistics, medical, construction, and contracts. This page collects expressions of interest for future driver and operations roles — it does not announce open vacancies.',
      noVacanciesTitle: 'No open vacancies are announced here',
      noVacanciesBody:
        'There are no confirmed open positions, salaries, or benefits published on this page. Registering interest does not guarantee an interview or employment. Confirmed vacancies, if any, will be published here by the founder.',
      areasTitle: 'Areas of interest',
      areas: [
        {
          title: 'Delivery Driving',
          description:
            'Interest in future driving roles connected to delivery and logistics operations, subject to confirmed requirements.',
        },
        {
          title: 'Fleet & Vehicle Operations',
          description:
            'Interest in future roles supporting vehicle readiness, assignment, and day-to-day fleet coordination.',
        },
        {
          title: 'Operations Support',
          description:
            'Interest in future roles supporting scheduling, documentation, and operational follow-up.',
        },
        {
          title: 'Supervision & Coordination',
          description:
            'Interest in future roles coordinating drivers and operational teams, subject to experience and confirmed scope.',
        },
      ],
      requirementsTitle: 'General requirements checklist',
      requirementsBody:
        'The following are general items typically checked for driving and operations roles. They are not legal advice and do not replace official requirements:',
      requirements: [
        'A valid driving licence appropriate to the vehicle category, where the role requires driving.',
        'Valid identity and residency documents (such as iqama) where applicable, kept in date.',
        'Any sponsorship transfer, where applicable, completed through the official process under Saudi regulations.',
        'Medical fitness checks where required by regulation or by the confirmed role requirements.',
        'Accurate contact details so the team can reach you if a confirmed opportunity matches.',
      ],
      requirementsNote:
        'Eligibility, sponsorship, and licensing are always subject to Saudi regulations and the confirmed requirements of a specific role. Nothing on this page is a promise of sponsorship, employment, salary, or benefits.',
      formTitle: 'Register your interest',
      formNote:
        'This form is not connected yet. A verified delivery channel is REQUIRED from the founder, so nothing you type here is sent or stored.',
      nameLabel: 'Full name',
      namePlaceholder: 'Full name',
      phoneLabel: 'Mobile number',
      phonePlaceholder: '05xxxxxxxx',
      areaLabel: 'Area of interest',
      experienceLabel: 'Years of relevant experience',
      licenceLabel: 'Driving licence type (if any)',
      licencePlaceholder: 'e.g. Private',
      messageLabel: 'Anything we should know?',
      messagePlaceholder: 'Platform experience, city, availability…',
      submit: 'Register interest',
      errors: {
        name: 'Please enter your name.',
        phone: 'Please enter a valid Saudi mobile (05xxxxxxxx).',
        message: 'Please add a short note (at least 10 characters).',
      },
      noticeTitle: 'Interest not sent — channel not connected yet',
      noticeBody:
        'Thank you for preparing your expression of interest. It has not been sent or stored, because a verified delivery channel is still REQUIRED from the founder. Once it is published on this page, this form will be connected.',
      detailsTitle: 'Recruitment contact to be confirmed',
    },
  },
  ar: {
    divisionPage: {
      eyebrow: 'قطاعاتنا',
      focusTitle: 'مجالات التركيز المستهدفة',
      focusBody:
        'تصف المجالات التالية التوجه الذي يُستهدف تطوير هذا القطاع فيه. وهي تطلعات وموضوعات تخطيط، وليست خدمات أو تراخيص أو مشاريع مؤكدة.',
      principlesTitle: 'أسلوب عملنا المستهدف',
      relatedTitle: 'قطاعات أخرى',
      contactTitle: 'لنبنِ ما هو قادم.',
      contactBody:
        'تواصل مع فيفانتيا نوفا لمناقشة الفرص والشراكات واستفسارات الأعمال.',
      contactCta: 'تواصل مع فريقنا',
      backToDivisions: 'جميع القطاعات',
    },
    divisions: {
      logistics: {
        metaTitle: 'قطاع الخدمات اللوجستية — فيفانتيا نوفا',
        metaDescription:
          'التوجه اللوجستي المستهدف لفيفانتيا نوفا: نقل البضائع وتنسيقها وسلاسل الإمداد الداعمة لها. وستُعلن الخدمات المحددة بعد تأكيدها.',
        tagline: 'نقل البضائع. وتنسيق سلاسل الإمداد.',
        intro: [
          'الخدمات اللوجستية هي أحد توجهات الأعمال الأربعة المستهدفة لفيفانتيا نوفا، وتركز على نقل البضائع وتنسيقها وسلاسل الإمداد الداعمة لها.',
          'يُطوَّر هذا القطاع بعقلية تشغيلية: تخطيط واضح، وتنسيق موثوق، وشراكات تُبنى على المدى الطويل. وستُنشر الخدمات ومناطق التغطية والمشاريع المحددة فقط بعد تأكيدها.',
        ],
        focusAreas: [
          {
            title: 'تنسيق نقل البضائع',
            description:
              'تركيز مستهدف على تخطيط وتنسيق نقل البضائع بموثوقية وشفافية.',
          },
          {
            title: 'دعم سلاسل الإمداد',
            description:
              'تركيز مستهدف على الحلقات المحيطة بالنقل — الجدولة والتسليم والتواصل بين الأطراف.',
          },
          {
            title: 'تشغيل الأسطول والسائقين',
            description:
              'تركيز مستهدف على تشغيل منظم للأسطول والسائقين، مدعوم بأنظمة إدارة منظمة.',
          },
          {
            title: 'تطوير الشراكات',
            description:
              'تركيز مستهدف على بناء علاقات طويلة الأمد مع الشركات التي تعتمد على خدمات لوجستية موثوقة.',
          },
        ],
        note: 'الخدمات اللوجستية المؤكدة والتراخيص ومناطق التغطية والمشاريع: مطلوبة (REQUIRED) من المؤسس قبل النشر. ولا يمثل أي محتوى في هذه الصفحة عرض خدمة مؤكداً.',
      },
      medical: {
        metaTitle: 'القطاع الطبي — فيفانتيا نوفا',
        metaDescription:
          'التوجه الطبي المستهدف لفيفانتيا نوفا، ويركز على فرص الأعمال المرتبطة بالرعاية الصحية. ولا يمثل هذا خدمات سريرية أو طبية مرخصة.',
        tagline: 'فرص أعمال في الرعاية الصحية، بمسؤولية.',
        intro: [
          'يركز التوجه الطبي لفيفانتيا نوفا على فرص الأعمال المرتبطة بالرعاية الصحية، ويُستكشف بعقلية تضع الامتثال أولاً.',
          'لا يمثل هذا القطاع خدمات سريرية أو طبية مرخصة، ولا تُقدم أي خدمة رعاية صحية عبر هذا الموقع. وأي نشاط مستقبلي في هذا القطاع سيُعلن عنه فقط بعد ترخيصه وتأكيده بشكل صحيح.',
        ],
        focusAreas: [
          {
            title: 'فرص أعمال الرعاية الصحية',
            description:
              'تركيز مستهدف على تحديد فرص أعمال مسؤولة مرتبطة بقطاع الرعاية الصحية.',
          },
          {
            title: 'جاهزية المرافق والبنية التحتية',
            description:
              'تركيز مستهدف على المرافق والبنية التحتية التي تعتمد عليها بيئات الرعاية الصحية.',
          },
          {
            title: 'استكشاف الشراكات',
            description:
              'تركيز مستهدف على الشراكات مع أطراف مؤهلة ومرخصة حيثما يتطلب القطاع ذلك.',
          },
          {
            title: 'تخطيط يضع الامتثال أولاً',
            description:
              'تركيز مستهدف على التخطيط حول الأنظمة وسلامة المرضى قبل أي خطوة تجارية.',
          },
        ],
        note: 'مهم: لا تقدم فيفانتيا نوفا خدمات سريرية أو طبية مرخصة. النطاق المؤكد والتراخيص والشركاء لهذا القطاع: مطلوبة (REQUIRED) من المؤسس قبل النشر.',
      },
      construction: {
        metaTitle: 'قطاع الإنشاءات — فيفانتيا نوفا',
        metaDescription:
          'توجه الإنشاءات المستهدف لفيفانتيا نوفا: البناء والبنية التحتية والبيئات الهندسية التي تنفذها. وستُعلن الخدمات المحددة بعد تأكيدها.',
        tagline: 'بناء بقصد. وتنفيذ بانضباط.',
        intro: [
          'الإنشاءات هي أحد توجهات الأعمال الأربعة المستهدفة لفيفانتيا نوفا، وتركز على البناء والبنية التحتية والبيئات الهندسية التي تنفذها.',
          'يُطوَّر هذا القطاع حول التخطيط المنضبط والتوثيق الواضح وثقافة واعية بالسلامة. وستُنشر الخدمات والتصنيفات والمشاريع المحددة فقط بعد تأكيدها.',
        ],
        focusAreas: [
          {
            title: 'توجه مشاريع البناء',
            description:
              'تركيز مستهدف على أعمال البناء بتخطيط منظم ومساءلة واضحة.',
          },
          {
            title: 'توجه البنية التحتية',
            description:
              'تركيز مستهدف على فرص مرتبطة بالبنية التحتية تدعم المجتمعات والصناعة المتنامية.',
          },
          {
            title: 'التنسيق الهندسي',
            description:
              'تركيز مستهدف على تنسيق الأنشطة الهندسية والمشتريات وأعمال الموقع التي يعتمد عليها المشروع.',
          },
          {
            title: 'ثقافة الجودة والسلامة',
            description:
              'تركيز مستهدف على ضبط الجودة وسلامة الموقع كمعايير عمل غير قابلة للتفاوض.',
          },
        ],
        note: 'خدمات الإنشاءات المؤكدة والتصنيفات والتراخيص والمشاريع: مطلوبة (REQUIRED) من المؤسس قبل النشر. ولا يمثل أي محتوى في هذه الصفحة عرض خدمة مؤكداً.',
      },
      contracts: {
        metaTitle: 'قطاع العقود — فيفانتيا نوفا',
        metaDescription:
          'توجه العقود المستهدف لفيفانتيا نوفا: الاتفاقيات المؤسسية والمشتريات والعلاقات التجارية. وستُعلن الخدمات المحددة بعد تأكيدها.',
        tagline: 'اتفاقيات واضحة. وعلاقات تجارية أقوى.',
        intro: [
          'العقود هي أحد توجهات الأعمال الأربعة المستهدفة لفيفانتيا نوفا، وتركز على الاتفاقيات المؤسسية والمشتريات والعلاقات التجارية.',
          'يُطوَّر هذا القطاع حول الوضوح: اتفاقيات منظمة جيداً، وعمليات شفافة، وعلاقات مصممة للاستمرار بعد انتهاء أي تعامل واحد. وستُنشر الخدمات والارتباطات المحددة فقط بعد تأكيدها.',
        ],
        focusAreas: [
          {
            title: 'الاتفاقيات المؤسسية',
            description:
              'تركيز مستهدف على هيكلة اتفاقيات واضحة ومتوازنة بين الشركات.',
          },
          {
            title: 'توجه المشتريات',
            description:
              'تركيز مستهدف على عمليات مشتريات منظمة تدعم القطاعات الأخرى والشركاء.',
          },
          {
            title: 'العلاقات التجارية',
            description:
              'تركيز مستهدف على بناء علاقات تجارية موثوقة والحفاظ عليها عبر الزمن.',
          },
          {
            title: 'التوثيق والحوكمة',
            description:
              'تركيز مستهدف على سجلات دقيقة ومسؤوليات محددة ومتابعة منضبطة.',
          },
        ],
        note: 'خدمات العقود المؤكدة والارتباطات والشركاء: مطلوبة (REQUIRED) من المؤسس قبل النشر. ولا يمثل أي محتوى في هذه الصفحة عرض خدمة مؤكداً.',
      },
    },
    aboutPage: {
      metaTitle: 'من نحن — فيفانتيا نوفا',
      metaDescription:
        'نتعرف على فيفانتيا نوفا: منصة أعمال متعددة القطاعات تُبنى في مجالات الخدمات اللوجستية والطبية والإنشاءات والعقود.',
      eyebrow: 'من نحن',
      title: 'نتعرف على فيفانتيا نوفا',
      intro: [
        'تُبنى فيفانتيا نوفا كمنصة أعمال متعددة القطاعات، تجمع أربعة توجهات أعمال مستهدفة تحت هوية واحدة ومعيار واحد من الاحترافية.',
        'من المستهدف أن يتطور كل قطاع بتركيزه الخاص، مع التزام مشترك بالتواصل الواضح والشراكات الموثوقة والقيمة طويلة الأمد. وستُنشر المعلومات التفصيلية عن كل قطاع فور تأكيدها.',
        'نفضل أن ننشر أقل ونقف خلف كل كلمة، على أن نملأ هذه الصفحة بادعاءات لم تُؤكد بعد. ما تقرأه هنا هو التوجه؛ وستتبعه التفاصيل المؤكدة.',
      ],
      divisionsTitle: 'أربعة قطاعات. هوية مؤسسية واحدة.',
      divisionsBody:
        'تصف القطاعات التالية توجهات أعمال مستهدفة. وسيُعلن عن الخدمات والتراخيص والمشاريع المحددة فقط بعد تأكيدها.',
      placeholdersTitle: 'معلومات الشركة بانتظار التأكيد',
      profileLabel: 'الملف التعريفي للشركة',
      registrationLabel: 'بيانات التسجيل',
      leadershipLabel: 'معلومات القيادة',
      historyLabel: 'تاريخ الشركة',
      required: 'مطلوب (REQUIRED) — يقدمه المؤسس',
      contactCta: 'تواصل مع فريقنا',
    },
    contactPage: {
      metaTitle: 'تواصل معنا — فيفانتيا نوفا',
      metaDescription:
        'تواصل مع فيفانتيا نوفا لمناقشة الفرص والشراكات واستفسارات الأعمال. وستُنشر بيانات التواصل الموثقة قبل الإطلاق.',
      eyebrow: 'تواصل معنا',
      title: 'لنبنِ ما هو قادم.',
      body: 'تواصل مع فيفانتيا نوفا لمناقشة الفرص والشراكات واستفسارات الأعمال.',
      formTitle: 'إرسال استفسار',
      formNote:
        'هذا النموذج غير متصل بعد. بيانات التواصل الموثقة وقناة التسليم مطلوبة (REQUIRED) من المؤسس، لذا لا يُرسل ولا يُحفظ أي شيء تكتبه هنا.',
      nameLabel: 'اسمك',
      namePlaceholder: 'الاسم الكامل',
      emailLabel: 'البريد الإلكتروني',
      emailPlaceholder: 'name@example.com',
      divisionLabel: 'القطاع محل الاهتمام',
      divisionGeneral: 'استفسار عام',
      messageLabel: 'الرسالة',
      messagePlaceholder: 'كيف يمكننا مساعدتك؟',
      submit: 'إرسال الاستفسار',
      errors: {
        name: 'يرجى إدخال اسمك.',
        email: 'يرجى إدخال بريد إلكتروني صحيح.',
        message: 'يرجى إدخال رسالة لا تقل عن 10 أحرف.',
      },
      noticeTitle: 'لم يُرسل الاستفسار — القناة غير متصلة بعد',
      noticeBody:
        'شكراً لتحضير استفسارك. لم يُرسل ولم يُحفظ، لأن بيانات التواصل الموثقة وقناة التسليم ما زالت مطلوبة (REQUIRED) من المؤسس. وبمجرد نشرها في هذه الصفحة، سيُربط هذا النموذج.',
      detailsTitle: 'بيانات التواصل بانتظار التأكيد',
    },
    careersPage: {
      metaTitle: 'الوظائف — فيفانتيا نوفا',
      metaDescription:
        'عبّر عن اهتمامك بأدوار مستقبلية في القيادة والعمليات لدى فيفانتيا نوفا. لا تُعلن في هذه الصفحة وظائف شاغرة أو رواتب أو مزايا.',
      eyebrow: 'الوظائف',
      title: 'عبّر عن اهتمامك',
      body: 'تُبنى فيفانتيا نوفا في مجالات الخدمات اللوجستية والطبية والإنشاءات والعقود. تجمع هذه الصفحة إبداء الاهتمام بأدوار مستقبلية في القيادة والعمليات — ولا تعلن عن وظائف شاغرة.',
      noVacanciesTitle: 'لا وظائف شاغرة معلنة هنا',
      noVacanciesBody:
        'لا توجد وظائف مفتوحة مؤكدة أو رواتب أو مزايا منشورة في هذه الصفحة. وتسجيل الاهتمام لا يضمن مقابلة أو توظيفاً. وأي وظائف مؤكدة ستُنشر هنا من المؤسس.',
      areasTitle: 'مجالات الاهتمام',
      areas: [
        {
          title: 'قيادة التوصيل',
          description:
            'الاهتمام بأدوار قيادة مستقبلية مرتبطة بعمليات التوصيل والخدمات اللوجستية، وفق المتطلبات المؤكدة.',
        },
        {
          title: 'عمليات الأسطول والمركبات',
          description:
            'الاهتمام بأدوار مستقبلية تدعم جاهزية المركبات وإسنادها وتنسيق الأسطول اليومي.',
        },
        {
          title: 'دعم العمليات',
          description:
            'الاهتمام بأدوار مستقبلية تدعم الجدولة والتوثيق والمتابعة التشغيلية.',
        },
        {
          title: 'الإشراف والتنسيق',
          description:
            'الاهتمام بأدوار مستقبلية في تنسيق السائقين وفرق العمليات، وفق الخبرة والنطاق المؤكد.',
        },
      ],
      requirementsTitle: 'قائمة المتطلبات العامة',
      requirementsBody:
        'فيما يلي عناصر عامة تُفحص عادة لأدوار القيادة والعمليات. وهي ليست استشارة قانونية ولا تحل محل المتطلبات الرسمية:',
      requirements: [
        'رخصة قيادة سارية مناسبة لفئة المركبة، حيث يتطلب الدور القيادة.',
        'مستندات هوية وإقامة سارية (مثل الإقامة) حيثما ينطبق، مع الحفاظ على سريانها.',
        'أي نقل كفالة، حيثما ينطبق، يُستكمل عبر الإجراء الرسمي وفق الأنظمة السعودية.',
        'فحوصات اللياقة الطبية حيثما تتطلبها الأنظمة أو متطلبات الدور المؤكدة.',
        'بيانات تواصل دقيقة ليتمكن الفريق من الوصول إليك إذا تطابقت فرصة مؤكدة.',
      ],
      requirementsNote:
        'الأهلية والكفالة والترخيص تخضع دائماً للأنظمة السعودية ومتطلبات الدور المحدد المؤكدة. ولا يمثل أي محتوى في هذه الصفحة وعداً بكفالة أو توظيف أو راتب أو مزايا.',
      formTitle: 'سجّل اهتمامك',
      formNote:
        'هذا النموذج غير متصل بعد. قناة تسليم موثقة مطلوبة (REQUIRED) من المؤسس، لذا لا يُرسل ولا يُحفظ أي شيء تكتبه هنا.',
      nameLabel: 'الاسم الكامل',
      namePlaceholder: 'الاسم الكامل',
      phoneLabel: 'رقم الجوال',
      phonePlaceholder: '05xxxxxxxx',
      areaLabel: 'مجال الاهتمام',
      experienceLabel: 'سنوات الخبرة ذات الصلة',
      licenceLabel: 'نوع رخصة القيادة (إن وجدت)',
      licencePlaceholder: 'مثال: خاصة',
      messageLabel: 'أي شيء يجب أن نعرفه؟',
      messagePlaceholder: 'خبرة المنصات، المدينة، التوفر…',
      submit: 'تسجيل الاهتمام',
      errors: {
        name: 'يرجى إدخال اسمك.',
        phone: 'يرجى إدخال رقم جوال سعودي صحيح (05xxxxxxxx).',
        message: 'يرجى إضافة ملاحظة قصيرة (10 أحرف على الأقل).',
      },
      noticeTitle: 'لم يُرسل الاهتمام — القناة غير متصلة بعد',
      noticeBody:
        'شكراً لتحضير إبداء اهتمامك. لم يُرسل ولم يُحفظ، لأن قناة التسليم الموثقة ما زالت مطلوبة (REQUIRED) من المؤسس. وبمجرد نشرها في هذه الصفحة، سيُربط هذا النموذج.',
      detailsTitle: 'بيانات تواصل التوظيف بانتظار التأكيد',
    },
  },
} as const;

export type PagesContent = (typeof pagesContent)['en'];

/** Pure enquiry validation shared by the contact form and its tests. */
export function validateEnquiry(input: {
  name: string;
  email: string;
  message: string;
}): { name?: string; email?: string; message?: string } {
  const errors: { name?: string; email?: string; message?: string } = {};

  if (!input.name.trim()) errors.name = 'name';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()))
    errors.email = 'email';
  if (input.message.trim().length < 10) errors.message = 'message';

  return errors;
}

/** Pure expression-of-interest validation shared by careers form + tests. */
export function validateExpressionOfInterest(input: {
  name: string;
  phone: string;
  message: string;
}): { name?: string; phone?: string; message?: string } {
  const errors: { name?: string; phone?: string; message?: string } = {};
  const digits = input.phone.replace(/\D/g, '');
  const normalized = digits.startsWith('966') ? `0${digits.slice(3)}` : digits;

  if (!input.name.trim()) errors.name = 'name';
  if (!/^05\d{8}$/.test(normalized)) errors.phone = 'phone';
  if (input.message.trim().length < 10) errors.message = 'message';

  return errors;
}
