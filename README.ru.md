# Lampa Sync

Единый плагин Lampa: Simkl AUTH V2, scrobbling воспроизведения и двусторонняя синхронизация статусов с Lampa Watch Later.

**Статус:** 3.0.0-alpha.1 — закрытая alpha для одного пользователя. Пока не опубликована и не установлена вместо текущего live-плагина.

## Состав

- Один активный провайдер — Simkl.
- Один устанавливаемый файл — Lampa-Sync.js.
- AUTH V2 Device Authorization, необязательное сохранение refresh token, отображение тарифа аккаунта.
- Scrobbling с настраиваемым порогом завершения 50–100% (по умолчанию 80%).
- Кнопка статуса Simkl на детальной карточке Lampa; список статусов зависит от каталога Simkl.
- Simkl Plan to Watch → Lampa Watch Later и Lampa Watch Later → Simkl Plan to Watch.
- Одноразовый перенос авторизации, настроек, кэша, связей и checkpoint текущего пользователя в ключи lampa_sync_*.

Несколько активных провайдеров не поддерживаются. Trakt и серверный broker не входят в этот релиз. Синхронизация истории и рейтингов пока не реализована.

## Установка

Старые URL bylampa-simkl при переключении будут выведены из эксплуатации. Новый адрес:

https://twoulted5-netizen.github.io/lampa-sync/Lampa-Sync.js

Он заработает после переименования GitHub-репозитория в lampa-sync и публикации GitHub Pages. До завершения переключения эта alpha не является публичной установкой.

## Разработка

Требования: Node.js 22+ и npm.

    npm ci
    npm run check

npm run check выполняет более 55 unit/contract/regression тестов, собирает dist/Lampa-Sync.js, проверяет синтаксис bundle и совпадение версии в plugin header, Runtime и package.

Экспорт истории сохранён только как инструмент разработчика: tools/history-extractor.dev.js. Он не входит в устанавливаемый bundle и не публикуется через Pages.

## Breaking changes

Сейчас проект рассчитан на одного пользователя. Совместимость со старыми плагинами, их ID и старыми install URL не сохраняется. Данные текущего пользователя переносятся одноразовой миграцией; старый код и старые адреса не поддерживаются.

Подробности: ARCHITECTURE.md и docs/legacy-identifier-map.md.