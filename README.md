# silaunion-automation — навык (skill) для автоматизации SILA Union

Готовый инструментарий для агентов (Claude Code, OpenClaw, Codex, OpenCode и любых других),
которым нужно работать с диаграммами бизнес-процессов в **SILA Union** (rea.silaunion.ru):
исследовать репозиторий, клонировать и адаптировать комплекты диаграмм, переименовывать
содержимое, связывать декомпозиции, рендерить и проверять результат.

Пакет следует соглашению **Agent Skills** (папка с SKILL.md + вспомогательные файлы) —
такой формат понимают большинство современных харнесов.

A ready-made **Agent Skills** package for automating the SILA Union business-process modeling
platform from any coding agent. See "Quick start" below; agent instructions live in SKILL.md.

---

## Структура

~~~
silaunion-automation/
├── SKILL.md                          # инструкции для агента (начинать отсюда)
├── README.md                         # этот файл
├── references/
│   ├── api.md                        # справочник эндпоинтов API + особенности
│   └── data-model.md                 # модель данных: узлы, диаграммы, объекты, таблицы
├── scripts/
│   └── sila-union-api.js             # библиотека для контекста страницы (window.SilaAPI)
└── examples/
    └── workflow-clone-and-relabel.md # разобранный по шагам реальный сценарий
~~~

## Предпосылки (обязательны)

1. **Залогиненная вкладка SILA Union** в браузере, которым может управлять агент
   (Playwright / CDP / встроенный browser-инструмент харнеса).
2. Возможность **исполнять JavaScript в контексте страницы** (page.evaluate и т.п.).

Весь API работает только из контекста залогиненной страницы (авторизация — сессионные куки).
Внешние HTTP-клиенты без сессии получат 401/403.

## Быстрый старт

1. Скопируйте папку скилла в свой харнес (см. ниже).
2. Откройте вкладку SILA Union, убедитесь что вы залогинены.
3. Скажите агенту задачу, например: «по примерам из папки “Проект” создай комплект диаграмм
   для компании X в папке Y».
4. Агент найдёт SKILL.md, загрузит scripts/sila-union-api.js в страницу и выполнит работу.

Проверка, что всё подключено (агент может запустить в странице):

~~~js
// inject scripts/sila-union-api.js, then:
await SilaAPI.init();
const report = await SilaAPI.selfTest({
  folderId: '<id папки>',
  modelId: '<id любой диаграммы>',
  testRenameNodeId: '<id узла для rename-теста>',
});
~~~

## Установка в харнесы

### Claude Code

Проектный уровень (рекомендуется — вместе с репозиторием курса):

~~~
<repo>/.claude/skills/silaunion-automation/   <- сюда положить содержимое пакета
~~~

Или глобально: ~/.claude/skills/silaunion-automation/

Claude Code сам найдёт SKILL.md по имени/описанию и подключит при релевантной задаче.

### OpenClaw

Положите папку в skills/ рабочего пространства агента (например ~/.openclaw/workspace/skills/
или skills/ проекта) — навык подхватится автоматически; можно также импортировать через
skill_workshop / конфигурацию Gateway.

### OpenAI Codex

Положите папку в репозиторий и добавьте в AGENTS.md строку:

~~~
For SILA Union diagram automation follow silaunion-automation/SKILL.md and use scripts/sila-union-api.js.
~~~

(Версии Codex с поддержкой skills читают папки вида skills/<name>/SKILL.md автоматически.)

### OpenCode

~~~
<repo>/.opencode/skills/silaunion-automation/
~~~

### Любой другой агент

Формат — обычные Markdown-инструкции + JS-файл. Достаточно:
1. положить папку в репозиторий;
2. сослаться на SKILL.md из AGENTS.md / CLAUDE.md / системного промпта;
3. дать агенту browser-доступ к залогиненной вкладке SILA Union.

## Как это работает (коротко)

- Агент исполняет все вызовы API как fetch **внутри страницы** (session cookies).
- Каталог API и DTO берёт из живой спеки /v3/api-docs — ничего не гадает.
- Новые диаграммы создаёт **клонированием примеров** с независимыми копиями объектов
  (POST /api/model/clone с createNewOriginId) — оформление сохраняется 1-в-1,
  меняется только текстовое содержимое.
- Текст блоков живёт в объектах (name/multilingualName/maskName), подписи рёбер и текстовые
  примечания — в элементах диаграммы.
- Декомпозиции (ссылка «блок → раскрывающая диаграмма») строятся через modelAssignments
  объекта + parentNodesInfo модели, с общим объектом в обеих диаграммах.
- Удаление узлов — **только через UI** (API erase всегда отвечает 403).

## Тесты

Скрипт содержит встроенную smoke-проверку SilaAPI.selfTest() (discovery, чтение определения
модели, рендер, rename round-trip). Актуальные результаты прогонов — в tests/smoke-test.md.

## Лицензия

MIT — см. [LICENSE](LICENSE).

## Ограничения и подводные камни

- DELETE /api/tree/actions/erase всегда даёт 403 «Access denied» (для любых узлов) —
  удалять только через интерфейс (в дереве: правый клик → Удалить).
- Переименование узла: Content-Type text/plain + тело в виде JSON-строки (с кавычками).
- Длинные подписи обрезаются многоточием: держите новые тексты близки к исходной длине.
- OBJECT-узлы скрыты в навигаторе по умолчанию (фильтр «Отображать объекты»).
