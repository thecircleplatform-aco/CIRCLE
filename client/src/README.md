# Circle Feature-First Source Layout

Top-level modules are intentionally constrained to:

- `auth`
- `chats`
- `drops`
- `explore`
- `rooms`
- `settings`
- `shared`

Each feature module follows:

- `screens/`
- `components/`
- `hooks/`
- `services/`
- `types/`
- `utils/`

`shared/` is the reusable cross-feature layer:

- `ui/`
- `composer/`
- `modals/`
- `navigation/`
- `theme/`
- `utils/`
- `constants/`

## Migration status

This refactor keeps behavior stable by introducing feature-module entry points
that re-export existing stable implementations, while progressively moving
feature logic under `src/*` in smaller safe steps.
