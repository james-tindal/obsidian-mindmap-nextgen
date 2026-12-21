export default {
  commands: {
    unpinned: 'فتح خريطة ذهنية غير مثبَّتة',
    pinned: 'فتح خريطة ذهنية مثبَّتة',
  },
  menu: {
    copyScreenshot: 'نسخ لقطة الشاشة',
    collapseAll: 'طيّ الكل',
    toolbar: {
      toolbar: 'شريط الأدوات',
      show: 'إظهار',
      hide: 'إخفاء',
    },
    pin: {
      pin: 'تثبيت',
      unpin: 'إلغاء التثبيت',
    }
  },
  fileSettingsButton: 'تعديل إعدادات الخريطة الذهنية',
  blockSettingsButton: 'تعديل إعدادات الكتلة',
  settings: {
    explanations: {
      file: [
        'لتعديل إعدادات ملف بعينه، انقر على الزر',
        'في الزاوية العلوية من علامة تبويب Markdown أو الخريطة الذهنية.',
      ],
      codeBlock: [
        'لتعديل إعدادات كل كتلة برمجية، مرّر المؤشر فوقها وانقر على الزر',
        'الذي يظهر في الزاوية العلوية.',
      ],
    },
    level: {
      global: 'عام',
      file: 'ملف',
      codeBlock: 'كتلة برمجية',
    },
    sectionHeadings: {
      coloring: 'التلوين',
      thickness: {
        heading: 'السُّمك',
        subHeading: 'يُقاس بالبكسل'
      },
      screenshots: {
        heading: 'لقطات الشاشة',
        subHeading: 'اختر الشكل الذي تريده للقطات الشاشة',
      },
      markmap: {
        heading: 'إعدادات Markmap',
        subHeading: 'إعدادات ضبط طريقة رسم Markmap للخرائط الذهنية',
      },
    },
    settings: {
      splitDirection: {
        name: 'اتجاه التقسيم',
        description: 'اتجاه تقسيم النافذة عند فتح خريطة ذهنية',
        horizontal: 'أفقي',
        vertical: 'عمودي',
      },
      highlight: {
        name: 'تمييز الخريطة الذهنية المضمَّنة',
        description: 'استخدام لون خلفية متباين للخرائط الذهنية المضمَّنة',
      },
      titleAsRootNode: {
        name: 'استخدام العنوان عقدةً جذرية',
        description: 'عند التفعيل، تكون العقدة الجذرية للخريطة الذهنية هي عنوان المستند',
      },
      coloring: {
        name: 'أسلوب التلوين',
        depth: 'التلوين حسب العمق',
        branch: 'التلوين حسب الفرع',
        single: 'لون واحد',
        description: {
          branch: 'في وضع الفرع، تُختار الألوان عشوائيًا',
          depth: 'في وضع العمق، تُلوَّن الفروع بحسب عمقها في الخريطة الذهنية',
          single: 'في وضع اللون الواحد، تكون جميع الفروع بلون واحد'
        },
      },
      depth1Color: {
        name: 'لون العمق 1',
        description: 'لون المستوى الأول من الخريطة الذهنية',
      },
      depth2Color: {
        name: 'لون العمق 2',
        description: 'لون المستوى الثاني من الخريطة الذهنية',
      },
      depth3Color: {
        name: 'لون العمق 3',
        description: 'لون المستوى الثالث من الخريطة الذهنية',
      },
      defaultColor: {
        singleName: 'اللون',
        name: 'اللون الافتراضي',
        description: 'لون المستوى الرابع وما بعده',
      },
      colorFreezeLevel: {
        name: 'مستوى تثبيت اللون',
        description: 'ستستخدم جميع الفروع الفرعية لون العقدة الأصلية لها بعد مستوى التثبيت',
        placeholder: 'مثال: 3'
      },
      depth1Thickness: 'العمق 1',
      depth2Thickness: 'العمق 2',
      depth3Thickness: 'العمق 3',
      defaultThickness: 'الافتراضي',
      screenshotTextColor: {
        name: 'لون نص لقطة الشاشة',
        description: 'لون النص في لقطة الشاشة. بدّل المفتاح بين التشغيل والإيقاف لتعطيل هذا اللون في لقطة الشاشة أو تفعيله',
      },
      screenshotBgStyle: {
        name: 'نمط خلفية لقطة الشاشة',
        description: 'اختر نمط خلفية لقطة الشاشة، وعند اختيار "اللون" ستُستخدم قيمة منتقي الألوان',
        transparent: 'شفافة',
        color: 'اللون',
        theme: 'السمة',
      },
      nodeMinHeight: {
        name: 'أدنى ارتفاع للعقدة',
        description: 'الحد الأدنى لارتفاع عقد الخريطة الذهنية',
        placeholder: 'مثال: 16',
      },
      lineHeight: {
        name: 'ارتفاع سطر نص العقدة',
        description: 'ارتفاع السطر للمحتوى داخل عقد الخريطة الذهنية',
        placeholder: 'مثال: 1em',
      },
      spacingVertical: {
        name: 'المسافة العمودية',
        description: 'المسافة العمودية بين عقد الخريطة الذهنية',
        placeholder: 'مثال: 5',
      },
      spacingHorizontal: {
        name: 'المسافة الأفقية',
        description: 'المسافة الأفقية بين عقد الخريطة الذهنية',
        placeholder: 'مثال: 80',
      },
      paddingX: {
        name: 'الحشو الأفقي',
        description: 'المسافة الفاصلة قبل محتوى عقد الخريطة الذهنية',
        placeholder: 'مثال: 8',
      },
      initialExpandLevel: {
        name: 'مستوى التوسيع الأولي',
        description: 'يحدد العمق الأولي للخريطة الذهنية. القيمة 0 تعني طيّ جميع العقد، '
                   + 'والقيمة 1 تعني توسيع العقدة الجذرية فقط، وهكذا. لتوسيع جميع العقد، اجعلها -1',
        placeholder: 'مثال: 2',
      },
      animationDuration: {
        name: 'مدة الحركة',
        description: 'مدة الحركة عند طيّ العقدة أو فردها',
        placeholder: 'مثال: 500',
      },
      maxWidth: {
        name: 'أقصى عرض',
        description: 'أقصى عرض لكل عقدة. القيمة 0 تعني بلا حد',
        placeholder: 'مثال: 130',
      },
    },
  },
}
