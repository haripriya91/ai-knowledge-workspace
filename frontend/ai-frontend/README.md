# Knowledge Workspace interface

Angular 19 standalone components with TypeScript, Signals, RxJS, Tailwind and responsive CSS. The interface covers registration/privacy review, workspace discovery, source navigation, streamed AI responses, notes, flashcards and quizzes.

## Commands

```bash
npm ci
npm start
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
```

The development server uses port 4200 and proxies `/api` to NestJS. Production builds are served by the supplied nginx container configuration. See the [project README](../../README.md), [interface design](../../docs/FINAL_UI_UPDATE.md) and [acceptance checks](../../docs/MANUAL_ACCEPTANCE.md).
