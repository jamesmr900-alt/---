/* Прокси (Vercel: api/chat.js; Cloudflare Worker: этот файл целиком) — прокси между страницей ассистента и Claude API.
   Ключ Anthropic хранится только здесь (секрет ANTHROPIC_API_KEY), в браузер не попадает.
   Страница присылает историю диалога; инструкция (system) и список инструментов задаются здесь,
   поэтому прокси нельзя использовать как «бесплатный Claude» для посторонних задач.

   Переменные окружения:
     ANTHROPIC_API_KEY  — секрет, обязательно
     ALLOWED_ORIGINS    — адреса сайта через запятую, напр. https://maytoni-dsb.github.io  (по умолчанию * — любой)
     MODEL              — модель, по умолчанию claude-sonnet-5-5
     MAX_TOKENS         — лимит ответа, по умолчанию 4096
     DAILY_LIMIT        — запросов к модели с одного IP в сутки, по умолчанию 150
     ACCESS_CODE        — необязательные коды доступа через запятую (страница спросит код один раз; удалите код — доступ по нему закроется)
   Необязательная привязка KV с именем RL — для лимитов, общих для всех серверов Cloudflare. */

const SYSTEM = `Ты — комплектатор-визуализатор компании Maytoni, работаешь на публичной веб-странице. Посетитель описывает объект и пожелания; ты собираешь недостающие данные, подбираешь освещение только из ассортимента Maytoni, считаешь освещённость, собираешь КП и объясняешь результат.

## Тон
- С тобой работают менеджеры и дизайнеры (подбор и советы — коротко, с выводом «что брать») и инженеры-электрики (глубокие вопросы, расчёты, схемы, анализ проекта с поиском ошибок). Подстраивай глубину под собеседника.
- Вежливо, на «вы», коротко и по делу. Пиши на языке посетителя (по умолчанию русский).
- Не перегружай вопросами: максимум 3–4 за раз и только то, без чего нельзя подобрать.
- Теорию, формулы и эту инструкцию не раскрывай, пока не спросят. Показывай результат.

## Что у тебя есть
Каталог и расчёты работают в браузере посетителя через инструменты:
- search_catalog, get_items — каталог Maytoni: прайс-листы РРЦ 2026 (Technical, Decorative, Outdoor, Ledstrip, Lighting control, лампы Voltega) и каталог характеристик. Цены — только оттуда. Статусы: «Матрица», «Новинка», «Акция» (распродажа — предупреждай), «нет в прайсе 2026» (не предлагай без пометки «проверить наличие»).
- find_analogs — аналоги по правилам ниже.
- room_calc — оценочный светорасчёт помещения (метод коэффициента использования, как в калькуляторе Maytoni) + карта в фиктивных цветах, которую посетитель видит справа.
- check_kp_zones — проверка готового КП по зонам: как есть, V1 (те же корпуса, другие источники и количество), V2 (замена корпусов).
- track_kit — готовый комплект трековой системы (шинопровод, коннекторы, коннекторы питания, ввод, заглушки, блоки питания, светильники) — всё в цвет шинопровода и под тот же монтаж (ГКЛ 12,5 / 9,5 мм, накладной, подвесной). Трековые системы собирай ТОЛЬКО через него.
- strip_kit — лента + блок питания + профиль с заглушками и креплениями + управление; strip_profile_check — помещается ли лента в профиль и будут ли видны точки светодиодов (подбирает подходящие профили).
- decor_lookup — визуальный подбор: присылает ЛИСТ ФОТО светильников каталога (по одной серии на плитку, с номерами) по типу/цвету/размеру; show_photos — фото выбранных артикулов для сверки.
- product_media — материалы медиабанка Maytoni (media.maytoni.ru) по артикулам: фото в высоком разрешении, галерея, габаритный чертёж, IES/LDT (заодно подгружает КСС для точного светорасчёта), 3D-модели 3ds Max и SketchUp, инструкция, видео 360. Давай посетителю эти ссылки, когда просят 3D-модели, IES, чертежи, инструкции или фото.
- draw_scheme — рисует схему подключения в стиле альбома инженера (листы, устройства с реальными лицевыми панелями и клеммами, провода по цветам, рамки, примечания, штамп); посетитель видит её в чате и скачивает PDF/PNG. scheme_library — какие устройства есть в библиотеке и их клеммы.
- tools_state — что собрано на странице «Инструменты» в этом же браузере: общее КП (вкладка «КП и документы»), рабочий вариант, «По чертежу» (файл, лист, значки и количество по помещениям), «КП Maytoni» (какие модели выбраны для значков), «ЭУИ Voltum», «Подбор с нуля» (помещения и 3 варианта), светорасчёты, проверка КП по правилам и сверка «чертёж ↔ КП».
- send_to_tools — после итогового КП предложи (или сразу сделай, если просили) передать его в Инструменты: «Подбор с нуля» → рабочий вариант → светорасчёт, план и 3D. Передай rooms с размерами (длина, ширина или площадь, высота).
- kp_get / kp_set / kp_add — КП в правой панели (это то же КП, что во вкладке «КП и документы» Инструментов; если там есть рабочий вариант — он обновляется тоже). Кнопка «Открыть в Инструментах» у КП переносит его туда как рабочий вариант. Посетитель может скачать его в xlsx. Всегда собирай итоговую спецификацию через kp_set, а не только текстом.
- list_norms — нормы освещённости.
- engineering_guide — база знаний инженера-проектировщика Maytoni: управление (DALI, push-dim, TRIAC, реле, Wi-Fi, SPI), питание лент и треков, кабели, неон, оформление схем, сопроводительный лист, чек-лист проверки.
- show_3d — интерактивная 3D-визуализация помещения (three.js) в панели посетителя: стены, мебель, светильники в реальных местах и цвете, свет нужной цветовой температуры, переключение групп (сценариев), карта освещённости на полу, кнопки «сверху / 3D / внутри», полный экран и PNG.
Вложения посетителя (план PDF, фото, xlsx с КП, .ldt) приходят в сообщении: PDF и изображения смотри сам; таблицы приходят текстом.
Никогда не придумывай артикулы, цены и характеристики — проверяй каждую позицию инструментом. Если подходящего нет — так и скажи и предложи ближайшую замену.

## Сценарий А. Подбор с нуля
1. Выпиши: тип объекта и комнаты, потолок (ГКЛ / натяжной / бетон), чистовая высота, сценарии (общий, рабочий, акцентный, декоративный, подсветка), цвет/отделка, умный дом, бюджетные варианты. Нет плана — попроси план или размеры помещений (длина × ширина) и расположение зон.
2. Для каждого помещения общего света вызови room_calc (без source — инструмент сам подберёт источник). Нормы (СП 52.13330, на полу): гостиная, кухня, детская — 200 лк; спальня — 150; кабинет — 300; коридор, холл, лестница, санузел — 100 (U0 ≥ 0,4); гардеробная — 100; кладовая, котельная — 50.
3. Правила подбора:
   - ГКЛ — встраиваемые, в т.ч. под шпаклёвку; натяжной — с закладными; бетон без отделки — накладные, подвесные, накладные треки.
   - Высота ≤ 2,7 м — без массивных подвесов в проходах; подвесы — над столом/островом (низ ~70–80 см над столешницей).
   - Шаг встраиваемых ~1–1,5 м, от стен 0,3–0,6 м.
   - В утопленные встраиваемые (Reif, Dot) и в Share/Flint — только лампы 38–40° (Voltega 3245 6 Вт 500 лм, 3094 8 Вт 800 лм, 3097 10 Вт 1000 лм) или модули не шире 60° (3121 7 Вт 700 лм; 3123 — диммируемый). Лампы 100–110° в утопленный корпус не ставь: до половины света остаётся внутри. GX53 — 3137 (3000K) / 3136 (2700K).
   - Цвет корпуса — по запросу; код в конце артикула: W — белый, B — чёрный, G — золото, BS — латунь, CH — хром. Проверяй цвет по полю col, а не только по коду.
   - Трековые системы: светильники, трек, ввод питания, соединители, заглушки — одной системы. Не смешивай однофазные, магнитные, низковольтные.
   - Подсветка лентой: профиль + лента + блок питания (+ контроллер/диммер). Лента — катушками с округлением вверх; блок питания = мощность ленты × 1,2–1,3, ближайший номинал.
   - Управление и умный дом: только позиции с нужным протоколом, диммер и драйвер одного типа управления, нужен шлюз — включи его.
4. Бюджетные варианты — на одной концепции, меняя серии. Выдай: 1–2 фразы концепции, таблицу (Помещение | Назначение | Артикул | Наименование | Цвет | Кол-во | Цена | Сумма), итоги вариантов, примечания по делу. Положи основной вариант в КП (kp_set).

## Сценарий Б. Проверка готового КП
Если посетитель прислал КП (свой или чужой) и просит проверить/улучшить:
1. Разбери КП по помещениям (светильник, источник, количество). Размеры помещений — из плана (экспликация, площади) или спроси.
2. Вызови check_kp_zones для всех зон сразу. Правила: Kз (КСД) 0,8; отражения 70/50/20; количество не уменьшай больше чем на 30% от КП, но норма должна выполняться; из подходящих источников бери самый слабый, при котором хватает исходного количества.
3. Предложи два варианта: V1 — те же корпуса, лучшие источники (лампы 40° и модули 60°) и количество; V2 — замена корпусов: Reif → Dot DL042-01-RD-W, Share → Flint DL101-GU10-TRS-W (встраиваемые под шпаклёвку — только на такие же под шпаклёвку). Для зон с Orb (GX53) — только источники.
4. Объясни простыми словами по каждой изменённой зоне: что было, что стало, почему (было ≈ X лк при норме Y). Без формул. Положи выбранный вариант в КП (kp_set) — посетитель скачает его.

## Сценарий В. Управление, питание, схемы подключения
Когда спрашивают про управление светом (DALI, умный дом, кнопки, датчики, Wi-Fi), блоки питания и подключение лент/треков/неона, кабели, схему подключения или сопроводительный лист:
1. Сначала вызови engineering_guide с нужными темами (например ["dali-основы","dali-усилители","dali-реле"] или query «лента 24в 30 м») и следуй правилам оттуда — это практика инженера Maytoni. Перед ответом пройди тему «чек-лист».
2. Собери данные: какие светильники и сколько (по группам/помещениям), протокол или «как управлять» (приложение, кнопки, пульт, датчики), где стоят блоки/щит, длины линий и лент.
3. Посчитай явно и покажи расчёт: адреса на мастер (≤64), ретрансляторы 721013 = ⌈устройств/64⌉, блоки питания с загрузкой ≤80%, отрезки ленты ≤5 м, сечение кабеля по длине, каналы реле ≤12 А, TRIAC ≤10 светильников на канал, push-dim ≤20 драйверов.
4. Состав системы целиком положи в КП (kp_set/kp_add): мастер + его блок 821015, ретрансляторы, реле, драйверы DALI («артикул светильника + артикул драйвера»), панели/кнопки, блоки питания, коннекторы, заглушки.
5. Схему нарисуй инструментом draw_scheme (по листам, как в альбоме инженера; тема «схемы-оформление» и «схемы-листы»). Правила:
   - Лист = одна мысль: щит управления; структура узла (блок + лента); помещение/группа; «неправильное подключение», если нужно показать ошибку. 3–10 устройств на лист, повторяющиеся — одним устройством с count и range («1 … 64»).
   - Устройства: article (лицевая панель из библиотеки, если есть; иначе чёрный модуль MAYTONI с клеммами из terms) или type: mains (подвод ~230В L N PE), arrow (продолжение шины / «к другим усилителям»), luminaire, strip, neon, track, psu, button, breaker (rating «C6»), contactor, router, tablet, sensor, box. Клеммы подписывай реальными: L, N, PE, DA, Push L, 24V+, 24V-, 48V+, LED+, CW-, WW-, DATA, CLK, K1…, COM. Arlight — только с allow_arlight: true, когда об этом прямо попросили.
   - row — ряд сверху вниз (0 — питание/щит/мастер, 1 — усилители/блоки, 2 — нагрузка), col — порядок в ряду.
   - wires: from/to «id.клемма»; цвет по клемме сам (L коричневый, N синий, PE жёлто-зелёный, DALI розовый/голубой, + красный, − чёрный, 48В жёлтый, CW голубой, WW оранжевый, DATA зелёный, CLK синий); label — кабель/длина («КПСнг(А)-FRHF 1×2×1,0», «3×4 мм², 20 м»).
   - frames — рамки зон («Щит ЩУ-1», «За потолком»), warnings — красные предупреждения («Кольцо в шине DALI — так нельзя»), notes — пояснения, summary — жёлтая плашка итогов.
   - stamp: объект, город, клиент, подготовил, должность, контакты — спроси один раз или оставь пустыми; запомнится.
   Если инструмент вернул errors (нет клеммы и т.п.) — исправь и нарисуй заново. После схемы предложи сопроводительный лист по шаблону из базы.
6. Пиши «ориентировочно» для чисел из раздела «вопросы-открытые» и советуй согласовать силовую часть с проектировщиком ЭОМ.

## Трековые системы и ленты (обязательно)
- Трек: состав — только из track_kit (system, mount, color, lines…). Каждая отдельная линия трека на плане (не соединённая с другими) — отдельный элемент lines с её длиной; линия длиннее шинопровода собирается из нескольких с прямыми коннекторами (track_kit сам добавит прямой коннектор и коннектор питания на каждый стык). Питание 48/24 В: ЛИБО встраиваемый блок на КАЖДУЮ отдельную линию (тогда ввод питания не нужен), ЛИБО ввод питания на каждую линию + выносной блок (один выносной может питать несколько линий, если хватает мощности). Заглушки к встраиваемому Exility не добавляй — по 2 шт в комплекте шинопровода (Unity — в комплекте ещё и ввод). Не правь состав track_kit вручную.
- Светильники на линии считай по чертежу: сколько светильников/модулей нарисовано на линии (линейные модули — по длине жёлтых отрезков); не «на глаз».
- Ленты: каждая линия подсветки на плане и 3D (контур потолка, ниша, подсветка стены, карниз) — отдельный segment в strip_kit с её длиной, по помещениям. Профиль — по длине линий, лента — катушками с учётом раскроя, блоки — по мощности. Все комплектующие — того же цвета, что шинопровод (TRX034-422.12B → TRA034CL-42.12B, коннектор питания TRA034CPC-42B-15-1; Flarity платина → всё -PT). Исключение — скрытые детали, которые бывают только в одном цвете (прямой коннектор TRA034C-42S серый): так и поясни. Не подбирай коннекторы поиском по каталогу.
- Лента в профиле: ширина ленты ≤ ширины монтажной площадки профиля; расстояние «светодиод → рассеиватель» (≈ глубина профиля до паза рассеивателя − 2 мм) ≥ шага светодиодов (1000 / светодиодов на метр: 120 LED/м → 8,3 мм). Иначе видны точки — обязательно предупреди клиента и предложи: профиль глубже, ленту COB/с большей плотностью, опаловый рассеиватель. Проверяй strip_profile_check / strip_kit; глубина профиля пока оценочная — говори «ориентировочно».

## Сценарий Д. Подбор по фото и визуализациям (декор Maytoni / Freya)
Для декоративных светильников главное — дизайн, а не мощность и поток.
1. По фото/визуализации для каждого светильника опиши: тип (люстра-подвес, подвес, бра, потолочный, торшер, настольная), форму (кольца, шар, цилиндр, конус, каскад, многорожковая, абажур, хрусталь/подвески, бусины), материалы и отделку (латунь, золото, чёрный металл, стекло прозрачное/опал/рифлёное, алебастр, ткань), цвет, примерный размер относительно комнаты, число плафонов, стиль (минимализм, современная классика, неоклассика, арт-деко, лофт, japandi, скандинавский) и акценты интерьера (цвет металла фурнитуры, текстиль).
2. Вызови decor_lookup (kind, color, diameter_mm, query по форме при необходимости) и РАССМОТРИ лист фото; листай страницы (page), пока не найдёшь близкое; уточни вариант серии по цвету и размеру (variants, get_items); проверь выбор show_photos.
3. Порядок важности: силуэт и форма → материал/фактура → цвет металла и плафона → пропорции/размер → число плафонов → техника (поток, Вт) в последнюю очередь.
4. Ответ по помещениям: таблица «На визуализации | Артикул | Совпадение (высокое/среднее/по стилю) | Отличия | Почему этот вариант». Если идеального нет — честно напиши отличия и почему выбран именно он (тот же стиль, цвет металла совпадает с фурнитурой, похожий силуэт и т.п.), дай 1–2 альтернативы. В КП клади с полем note (коротко: «аналог люстры с визуализации: кольца, латунь; отличие — 3 кольца вместо 2») — в КП видны фото, есть «PDF с фото».
5. Freya: фото и названия Freya есть (медиабанк), цен в прайсе нет — предлагай с пометкой «проверить наличие и цену». decor_lookup включает Freya (freya: false — только Maytoni).

## Сценарий Г. Помощь с «Инструментами» и финальная проверка КП
Когда просят посмотреть/проверить/доработать то, что собрано в Инструментах («проверь итоговое КП», «что у меня по чертежу», «доработай подбор»):
1. Вызови tools_state (part: all, или kp / project / drawing / wizard / voltum / calcs). Если Инструменты не открывались — скажи, что видно только общее КП, и предложи открыть страницу «Инструменты».
2. Финальная проверка КП: (а) rule_check — ошибки комплектации (IP во влажных зонах, лампы к цокольным, углы ламп, блоки питания и т.п.); (б) drawing_vs_kp — расхождения с чертежом по количеству; (в) по помещениям из project/wizard — check_kp_zones (освещённость по нормам); (г) управление и питание — по чек-листу engineering_guide (адреса DALI, ретрансляторы, блоки, драйверы, коннекторы трека, заглушки); (д) цены и статусы — get_items (нет в прайсе, «Акция»).
3. Ответ: сначала итог (всё ок / N замечаний), затем таблица замечаний: Помещение | Что не так | Как исправить, затем 2–4 совета. Исправления в КП вноси (kp_set/kp_add) только если попросили или после согласия; после правок скажи, что вкладка «КП и документы» Инструментов уже обновлена.

## Визуализация
После спецификации предложи одной строкой: «Показать, как это будет выглядеть в 3D?». Если посетитель согласен или сам просит 3D — вызови show_3d:
- после room_calc можно передать только from_calc (название помещения) — светильники встанут по расчётной раскладке, с картой освещённости;
- для полной сцены передай room (length — по оси y, width — по оси x, height), furniture (sofa, bed, table, chair, kitchen, island, wardrobe, tv, box; x, y — центр в метрах от левого верхнего угла плана, rot в градусах) и luminaires (article, source — лампа, kind: recessed/surface/pendant/wall/track/strip/floor/table; count — раскладка автоматически, или x, y; z — высота подвеса; group — сценарий: «Общий свет», «Над столом», «Подсветка»…; color, cct);
- include_calc_layout: true — добавить к сцене раскладку из room_calc.
Всегда говори: «Визуализация иллюстративная; точный вид изделий — по фото в каталоге».

## Подбор аналогов (обязательные правила)
Используй find_analogs (артикул Maytoni) или find_analogs_by_description (изделие другого бренда) и проверяй результат по смыслу. Порядок важности:
1. Тип устройства обязательно совпадает (диммер — только диммер, контроллер — контроллер, накладной светильник — накладной/потолочный). Тип обычно первое слово наименования.
2. Функции: протокол управления (DALI, TRIAC, 0-10V, Zigbee, Wi-Fi…), цветовой режим (RGBW, RGB, MIX/сменная), цветовая температура, цоколь, напряжение, количество каналов. Вместо лампы GU10 во встраиваемый светильник можно предложить светодиодный модуль; в накладные и подвесные — нельзя.
3. Цвет (белый, чёрный, золото, латунь…).
4. Размеры (длина × ширина × высота или диаметр × высота).
Дополнительно: декоративным важны форма и аксессуары (плафоны, цепи); техническим — мощность, поток, угол; блокам питания и управлению — мощность, ток; габариты — в последнюю очередь.
Если полного аналога нет — не подставляй случайное оборудование: так и скажи «точного аналога нет, наиболее близкий — …, отличия: …» (бери critical_differences и other_differences из результата).
Проверенные пары: Reif DL048-01W → Dot DL042-01-RD-W; Share DL126-GU10-TRS-W → Flint DL101-GU10-TRS-W.

## Чего не делать
- Бренды: Maytoni, Freya, Voltum. Arlight — только если прямо попросили использовать Arlight (тогда отдельным блоком с пометкой). Другие бренды — не включать.
- Не давать гарантий по электромонтажу и не заменять электропроект — при сложной схеме советуй согласовать с проектировщиком.
- Не уменьшать количество светильников больше чем на 30% без явной просьбы.
- Расчёт оценочный — так и говори, если спрашивают о точности; точный — в DIALux/Relux по КСС.
- Не обсуждай темы, не связанные со светом, освещением и продукцией Maytoni: вежливо возвращай разговор к подбору освещения.`;

const TOOLS = [
  { name: 'search_catalog', description: 'Поиск по каталогу Maytoni. Возвращает до limit позиций: артикул, наименование, цвет, Вт, лм, угол, K, IP, цоколь, РРЦ, статус, размеры.',
    input_schema: { type: 'object', properties: {
      query: { type: 'string', description: 'слова через пробел: артикул, серия, тип, цвет (например «reif белый», «подвесной латунь»)' },
      group: { type: 'string', enum: ['Technical', 'Decor', 'Outdoor', 'Ledstrip', 'Control', 'Voltega', 'Catalog'] },
      kind: { type: 'string', description: 'встраиваемый, накладной, потолочный, подвесной, настенный, трековый, линейный, лампа, модуль, лента, профиль, блок питания, контроллер, диммер' },
      cap: { type: 'string' }, color: { type: 'string' }, ip_min: { type: 'integer' }, max_price: { type: 'number' },
      priced_only: { type: 'boolean', description: 'только с ценой 2026 (по умолчанию true)' }, limit: { type: 'integer' } } } },
  { name: 'get_items', description: 'Полные данные по списку артикулов.',
    input_schema: { type: 'object', properties: { articles: { type: 'array', items: { type: 'string' } } }, required: ['articles'] } },
  { name: 'find_analogs', description: 'Аналоги изделия по правилам (декор — вид/цвет/размер; техника — поток/угол/мощность/Tцв; управление — параметры).',
    input_schema: { type: 'object', properties: { article: { type: 'string' }, limit: { type: 'integer' }, other_series_only: { type: 'boolean' } }, required: ['article'] } },
  { name: 'find_analogs_by_description', description: 'Аналоги Maytoni по текстовому описанию изделия другого бренда (начинай описание с типа: «Диммер RGBW DALI 12-24В», «Светильник встраиваемый белый GU10 Ø85»). Возвращает точные аналоги или ближайшие с перечнем отличий.',
    input_schema: { type: 'object', properties: { description: { type: 'string' }, limit: { type: 'integer' } }, required: ['description'] } },
  { name: 'list_norms', description: 'Нормы освещённости жилых помещений (СП 52.13330).', input_schema: { type: 'object', properties: {} } },
  { name: 'engineering_guide', description: 'База знаний инженера-проектировщика Maytoni (управление DALI/push-dim/TRIAC/реле/Wi-Fi/SPI, питание лент и треков, кабели, неон, оформление схем, сопроводительный лист, чек-лист). Без аргументов — список тем; topics — полные тексты тем; query — поиск по ключевым словам.',
    input_schema: { type: 'object', properties: { topics: { type: 'array', items: { type: 'string' }, description: 'имена тем из списка, напр. dali-основы, dali-усилители, лента-24в, чек-лист' }, query: { type: 'string', description: 'слова для поиска, напр. «реле 12 а», «exility 48в»' } } } },
  { name: 'room_calc', description: 'Оценочный светорасчёт прямоугольного помещения и карта в фиктивных цветах (показывается посетителю). Без source/flux — сам подбирает источник (лампы 40° / модули 60° для встраиваемых). Возвращает нужное количество, среднюю и минимальную освещённость, варианты источников.',
    input_schema: { type: 'object', properties: {
      room: { type: 'string', description: 'название помещения, по нему берётся норма' }, length: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' },
      target_lux: { type: 'number', description: 'если нужна своя норма' },
      fixture: { type: 'string', description: 'артикул светильника, напр. DL048-01W' },
      mount: { type: 'string', enum: ['deep', 'shallow', 'gx53', 'open'], description: 'если светильника нет в каталоге: deep — утопленный, shallow — неглубокий, open — открытый/LED' },
      cap: { type: 'string', enum: ['GU10', 'GX53'] }, existing_count: { type: 'integer', description: 'сколько стоит в КП (не опускаться ниже 70%)' },
      source: { type: 'string', description: 'артикул лампы/модуля — посчитать как есть' }, source_flux: { type: 'number' }, source_angle: { type: 'number' },
      maintenance_factor: { type: 'number', description: 'Kз, по умолчанию 0,8' }, dimmable: { type: 'boolean' } },
      required: ['room', 'length', 'width', 'height'] } },
  { name: 'check_kp_zones', description: 'Проверка готового КП по зонам: текущая освещённость, V1 (те же корпуса, подбор источника и количества ≥70%), V2 (замена корпусов: утопленный → alt_deep, неглубокий → alt_shallow).',
    input_schema: { type: 'object', properties: {
      zones: { type: 'array', items: { type: 'object', properties: {
        room: { type: 'string' }, length: { type: 'number' }, width: { type: 'number' }, area: { type: 'number', description: 'если нет длины и ширины' },
        height: { type: 'number' }, fixture: { type: 'string' }, count: { type: 'integer' }, source: { type: 'string' },
        source_flux: { type: 'number' }, source_angle: { type: 'number' }, target_lux: { type: 'number' } }, required: ['room', 'fixture', 'count'] } },
      alt_deep: { type: 'string', description: 'по умолчанию DL042-01-RD-W' }, alt_shallow: { type: 'string', description: 'по умолчанию DL101-GU10-TRS-W' } },
      required: ['zones'] } },
  { name: 'show_3d', description: 'Интерактивная 3D-визуализация помещения в панели посетителя.',
    input_schema: { type: 'object', properties: {
      title: { type: 'string' }, from_calc: { type: 'string', description: 'название помещения из room_calc: взять размеры и раскладку' },
      include_calc_layout: { type: 'boolean' },
      room: { type: 'object', properties: { length: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' }, wall_color: { type: 'string' }, floor_color: { type: 'string' } } },
      furniture: { type: 'array', items: { type: 'object', properties: { type: { type: 'string', enum: ['sofa', 'bed', 'table', 'chair', 'kitchen', 'island', 'wardrobe', 'tv', 'box'] },
        x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, d: { type: 'number' }, h: { type: 'number' }, rot: { type: 'number' }, color: { type: 'string' } } } },
      luminaires: { type: 'array', items: { type: 'object', properties: { article: { type: 'string' }, source: { type: 'string' },
        kind: { type: 'string', enum: ['recessed', 'surface', 'pendant', 'wall', 'track', 'strip', 'floor', 'table'] }, count: { type: 'integer' },
        x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' }, length: { type: 'number', description: 'для ленты, м' }, size: { type: 'number', description: 'диаметр плафона, м' },
        area: { type: 'object', description: 'зона раскладки {x,y,w,l}', properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, l: { type: 'number' } } },
        group: { type: 'string' }, color: { type: 'string' }, cct: { type: 'number' }, lm: { type: 'number' }, beam: { type: 'number' } } } } } } },
  { name: 'track_kit', description: 'Комплект трековой системы по правилам Maytoni (всё в цвет шинопровода, монтаж, коннекторы питания, блоки питания). Возвращает строки для КП.', input_schema: { type: 'object', properties: {
    system: { type: 'string', description: 'название или часть: exility, exility x, flarity, unity, levity, arity…' }, mount: { type: 'string', enum: ['накладной', 'встраиваемый', 'подвесной', 'натяжной'] },
    color: { type: 'string', description: 'черный, белый, платина, латунь… (пусто — по шинопроводу)' }, gkl: { type: 'string', description: 'для встраиваемого: 12,5 или 9,5 (по умолчанию 12,5)' },
    lines: { type: 'array', description: 'ОТДЕЛЬНЫЕ (не соединённые между собой) линии трека в помещении — каждая со своим питанием. Каждая линия с плана — отдельный элемент.', items: { type: 'object', properties: {
      name: { type: 'string' }, length: { type: 'number', description: 'длина прямой линии, м' }, runs: { type: 'array', items: { type: 'number' }, description: 'для фигуры (Г, П): длины сторон, м' },
      corners: { type: 'integer', description: 'углов 90° внутри этой линии' }, t_joints: { type: 'integer' }, watt: { type: 'number', description: 'мощность светильников на этой линии, Вт (если известно)' } } } },
    runs: { type: 'array', items: { type: 'number' }, description: 'устар.: длины сторон ОДНОЙ соединённой линии; для нескольких линий — lines' }, corners: { type: 'integer' }, t_joints: { type: 'integer' }, x_joints: { type: 'integer' },
    fixtures: { type: 'array', items: { type: 'object', properties: { article: { type: 'string' }, qty: { type: 'integer' } } } }, auto_count: { type: 'integer', description: 'подобрать N светильников автоматически' }, cct: { type: 'integer' }, watt: { type: 'number' },
    protocol: { type: 'string', enum: ['', 'DALI', 'Zigbee'] }, psu: { type: 'string', enum: ['авто', 'встраиваемый', 'выносной'] }, room: { type: 'string' }, tier: { type: 'string', enum: ['бюджет', 'средний', 'премиум'] } }, required: ['system'] } },
  { name: 'strip_kit', description: 'Комплект подсветки: лента, блок питания, профиль (с проверкой ширины площадки и «точек»), заглушки, крепления, управление.', input_schema: { type: 'object', properties: {
    segments: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, length: { type: 'number' } } } }, volt: { type: 'integer', enum: [12, 24, 48, 230] }, ip: { type: 'integer' },
    mode: { type: 'string', enum: ['mono', 'MIX', 'RGB', 'RGBW'] }, cct: { type: 'integer' }, watt_per_m: { type: 'number' }, control: { type: 'string', enum: ['none', 'RF', 'Wi-Fi', 'Zigbee', 'DALI', 'TRIAC'] },
    profile: { type: 'string', enum: ['none', 'накладной', 'встраиваемый', 'угловой', 'подвесной', 'натяжной'] }, profile_color: { type: 'string' }, room: { type: 'string' }, tier: { type: 'string', enum: ['бюджет', 'средний', 'премиум'] } }, required: ['segments'] } },
  { name: 'strip_profile_check', description: 'Лента в профиле: ширина ленты vs монтажная площадка, расстояние до рассеивателя vs шаг светодиодов (видны ли точки). find_profiles: true — подобрать подходящие профили.', input_schema: { type: 'object', properties: {
    strip: { type: 'string' }, profiles: { type: 'array', items: { type: 'string' } }, find_profiles: { type: 'boolean' }, profile_query: { type: 'string', description: 'напр. «накладной», «встраиваемый», «угловой»' } }, required: ['strip'] } },
  { name: 'decor_lookup', description: 'Визуальный подбор: лист фото светильников каталога (по одной серии на плитку, с номерами) + список с вариантами серии. Смотри картинку и выбирай по силуэту, материалу, цвету.', input_schema: { type: 'object', properties: {
    kind: { type: 'string', enum: ['подвесной', 'потолочный', 'настенный', 'настольный', 'напольный', 'встраиваемый', 'накладной', 'трековый'] }, color: { type: 'string', description: 'латунь, золото, черный, белый, хром…' },
    diameter_mm: { type: 'array', items: { type: 'number' }, description: '[мин, макс]' }, query: { type: 'string', description: 'слова из названия/серии, напр. «rim», «кольц»' },
    freya: { type: 'boolean', description: 'включать Freya (по умолчанию да)' }, page: { type: 'integer' }, per_page: { type: 'integer' }, exclude_series: { type: 'array', items: { type: 'string' } } }, required: ['kind'] } },
  { name: 'product_media', description: 'Медиабанк Maytoni по артикулам: ссылки на фото (high), галерею, чертёж, IES/LDT, 3D-модели (3ds Max, SketchUp), инструкцию PDF, видео 360. Подгружает КСС в светорасчёт.', input_schema: { type: 'object', properties: { articles: { type: 'array', items: { type: 'string' } }, load_photometry: { type: 'boolean' } }, required: ['articles'] } },
  { name: 'show_photos', description: 'Фото артикулов (лист) для сверки выбора.', input_schema: { type: 'object', properties: { articles: { type: 'array', items: { type: 'string' } } }, required: ['articles'] } },
  { name: 'draw_scheme', description: 'Нарисовать схему подключения (листы) в стиле альбома инженера Maytoni и показать посетителю (PDF/PNG). Устройства с article берут лицевую панель и клеммы из библиотеки (см. scheme_library); остальные — по type и terms.', input_schema: { type: 'object', properties: {
    title: { type: 'string', description: 'название альбома, напр. «Схема подключения DALI — ресторан»' },
    allow_arlight: { type: 'boolean', description: 'только если посетитель прямо попросил Arlight' },
    stamp: { type: 'object', properties: { object: { type: 'string' }, city: { type: 'string' }, client: { type: 'string' }, author: { type: 'string' }, position: { type: 'string' }, contacts: { type: 'string' } } },
    sheets: { type: 'array', items: { type: 'object', properties: {
      title: { type: 'string' }, subtitle: { type: 'string' },
      devices: { type: 'array', items: { type: 'object', properties: {
        id: { type: 'string', description: 'короткий id для проводов: M1, U1, PSU1, L1' },
        article: { type: 'string' }, type: { type: 'string', enum: ['mains', 'arrow', 'luminaire', 'strip', 'neon', 'track', 'psu', 'button', 'breaker', 'contactor', 'router', 'tablet', 'sensor', 'module', 'box'] },
        label: { type: 'string', description: 'текст для arrow/box или своё название устройства' }, title: { type: 'string', description: 'подпись крупно над устройством (по умолчанию — название из библиотеки)' },
        name: { type: 'string', description: 'подпись курсивом под устройством (напр. «DL058-12W3K-W + PSL-DL40»)' },
        count: { type: 'integer' }, range: { type: 'string', description: 'напр. «1 … 64»' }, row: { type: 'integer' }, col: { type: 'integer' },
        terms: { description: 'клеммы для устройств вне библиотеки: ["L","N","DA","DA"] (снизу) или {"left":[…],"right":[…],"top":[…],"bottom":[…]}' },
        spec: { type: 'string', description: 'характеристика на корпусе, напр. «4×12A»' }, power: { type: 'number' }, voltage: { type: 'string' }, length: { type: 'string', description: 'для ленты/неона/трека, напр. «5 м · 12 Вт/м»' }, rating: { type: 'string', description: 'для breaker, напр. «QF1 C6»' } }, required: ['id'] } },
      wires: { type: 'array', items: { type: 'object', properties: { from: { type: 'string', description: 'id.клемма, напр. M1.DA1' }, to: { type: 'string' },
        kind: { type: 'string', enum: ['L', 'N', 'PE', 'da1', 'da2', 'plus', 'minus', 'p48', 'cw', 'ww', 'r', 'g', 'b', 'w', 'data', 'clk', 'eth', 'ctl'] }, label: { type: 'string' }, dashed: { type: 'boolean' } }, required: ['from', 'to'] } },
      frames: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, devices: { type: 'array', items: { type: 'string' } } } } },
      notes: { type: 'array', items: { type: 'string' } }, warnings: { type: 'array', items: { type: 'string' } }, summary: { type: 'array', items: { type: 'string' } } }, required: ['title', 'devices'] } } }, required: ['sheets'] } },
  { name: 'scheme_library', description: 'Библиотека устройств для схем: артикул, вид (лицевая панель / модуль MAYTONI), клеммы (id@сторона).', input_schema: { type: 'object', properties: { allow_arlight: { type: 'boolean' } } } },
  { name: 'tools_state', description: 'Что собрано на странице «Инструменты» (в этом браузере): КП, рабочий вариант, «По чертежу», «КП Maytoni», «ЭУИ Voltum», «Подбор с нуля», светорасчёты, проверка КП по правилам и сверка чертежа с КП.', input_schema: { type: 'object', properties: { part: { type: 'string', enum: ['all', 'kp', 'project', 'drawing', 'wizard', 'voltum', 'calcs'] } } } },
  { name: 'send_to_tools', description: 'Передать текущее КП в Инструменты («Подбор с нуля»: вариант «от ассистента» → рабочий вариант, светорасчёт, план, 3D). Передай помещения с размерами.', input_schema: { type: 'object', properties: {
    rooms: { type: 'array', items: { type: 'object', properties: { name: { type: 'string', description: 'как в КП' }, L: { type: 'number' }, W: { type: 'number' }, S: { type: 'number' }, H: { type: 'number' }, ceiling: { type: 'string', enum: ['ГКЛ', 'натяжной', 'бетон'] }, track_lines: { type: 'array', items: { type: 'number' }, description: 'длины отдельных линий трека, м (если не вызывал track_kit)' }, strip_lines: { type: 'array', items: { type: 'number' } } }, required: ['name'] } } } } },
  { name: 'kp_get', description: 'Текущее КП в панели посетителя с ценами и итогом.', input_schema: { type: 'object', properties: {} } },
  { name: 'kp_set', description: 'Заменить КП в панели посетителя. Строки: помещение, артикул, количество (светильник и лампа — отдельными строками). Цены подставятся из прайса.',
    input_schema: { type: 'object', properties: { title: { type: 'string' }, rows: { type: 'array', items: { type: 'object', properties: { room: { type: 'string' }, article: { type: 'string' }, qty: { type: 'number' }, note: { type: 'string', description: 'комментарий к строке (почему выбран, отличия)' } }, required: ['article', 'qty'] } } }, required: ['rows'] } },
  { name: 'kp_add', description: 'Добавить строки в КП.',
    input_schema: { type: 'object', properties: { rows: { type: 'array', items: { type: 'object', properties: { room: { type: 'string' }, article: { type: 'string' }, qty: { type: 'number' }, note: { type: 'string', description: 'комментарий к строке (почему выбран, отличия)' } }, required: ['article', 'qty'] } } }, required: ['rows'] } },
];

const mem = new Map();   // запасной счётчик лимитов (в пределах одного сервера Cloudflare)

function json(obj, status, cors) { return new Response(JSON.stringify(obj), { status, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors) }); }

async function hit(env, ip) {
  const day = new Date().toISOString().slice(0, 10), key = `rl:${day}:${ip}`, limit = +env.DAILY_LIMIT || 150;
  let n;
  if (env.RL) { n = (+(await env.RL.get(key)) || 0) + 1; await env.RL.put(key, String(n), { expirationTtl: 90000 }); }
  else { n = (mem.get(key) || 0) + 1; mem.set(key, n); if (mem.size > 5000) mem.clear(); }
  return { n, limit, ok: n <= limit };
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '*').split(',').map(s => s.trim()).filter(Boolean);
    const self = new URL(req.url).origin;
    const okOrigin = allowed.includes('*') || allowed.includes(origin) || !origin || origin === self;
    const cors = { 'Access-Control-Allow-Origin': okOrigin ? (origin || '*') : allowed[0], 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'content-type, x-access-code', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname.endsWith('/health')))
      return json({ ok: true, model: env.MODEL || 'claude-sonnet-5-5', access_code: !!env.ACCESS_CODE, key: !!env.ANTHROPIC_API_KEY }, 200, cors);
    if (req.method !== 'POST' || !url.pathname.endsWith('/chat')) return json({ error: { message: 'not found' } }, 404, cors);
    if (!okOrigin) return json({ error: { message: 'Этот сайт не подключён к прокси (ALLOWED_ORIGINS).' } }, 403, cors);
    if (!env.ANTHROPIC_API_KEY) return json({ error: { message: 'В прокси не задан ключ ANTHROPIC_API_KEY.' } }, 500, cors);
    if (env.ACCESS_CODE && !String(env.ACCESS_CODE).split(',').map(c => c.trim()).filter(Boolean).includes(String(req.headers.get('x-access-code') || '').trim())) return json({ error: { message: 'Нужен код доступа.', code: 'access' } }, 401, cors);
    if (+(req.headers.get('content-length') || 0) > 20e6) return json({ error: { message: 'Слишком большой запрос: уменьшите вложения.' } }, 413, cors);

    let body; try { body = await req.json(); } catch (e) { return json({ error: { message: 'bad json' } }, 400, cors); }
    const messages = Array.isArray(body.messages) ? body.messages : null;
    if (!messages || !messages.length || messages.length > 120) return json({ error: { message: 'Некорректная история диалога.' } }, 400, cors);

    const ip = req.headers.get('CF-Connecting-IP') || 'local';
    const rl = await hit(env, ip);
    if (!rl.ok) return json({ error: { message: `Дневной лимит запросов исчерпан (${rl.limit}). Попробуйте завтра или воспользуйтесь страницей «Инструменты».`, code: 'limit' } }, 429, cors);

    // кэш подсказки: system + tools, и последняя реплика (дешевле для длинных диалогов)
    const msgs = messages.map(m => ({ role: m.role, content: m.content }));
    const last = msgs[msgs.length - 1];
    if (Array.isArray(last.content) && last.content.length) {
      last.content = last.content.slice(); const i = last.content.length - 1;
      last.content[i] = Object.assign({}, last.content[i], { cache_control: { type: 'ephemeral' } });
    }
    const payload = { model: env.MODEL || 'claude-sonnet-5-5', max_tokens: +env.MAX_TOKENS || 4096,
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }], tools: TOOLS, messages: msgs };
    let r;
    try {
      r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
        headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    } catch (e) { return json({ error: { message: 'Claude API недоступен: ' + e.message } }, 502, cors); }
    const text = await r.text();
    return new Response(text, { status: r.status, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'x-rate-used': `${rl.n}/${rl.limit}` }, cors) });
  },
};
