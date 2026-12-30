# Reglas para Agentes de IA — tu-chauchera-web

## Quality Gate obligatorio (SonarQube Community Build)

Antes de **cada** `git commit` y **cada** `git push`, es **obligatorio** ejecutar:

```bash
./scripts/sonar-gate.sh
# o vía pnpm:
pnpm sonar:gate
# si SonarQube está detenido y deseas iniciarlo automáticamente:
./scripts/sonar-gate.sh --auto-start
```

### Criterios de aprobación (no negociables)

1. Quality Gate **`Strict-Zero-Issues-95`** en estado **`PASSED` (`OK`)**.
2. Cobertura de pruebas unitarias **>= 95%** (global y en código nuevo).
3. **0 issues** (`violations = 0`): **0 bugs**, **0 vulnerabilidades**, **0 code smells**.
4. **0 security hotspots** sin revisar (`TO_REVIEW = 0`).

### Reglas estrictas

- Si el gate falla, el agente **debe corregir la causa raíz** (bugs, vulnerabilidades, code smells, security hotspots o falta de pruebas unitarias hasta alcanzar >= 95%) y volver a ejecutar `./scripts/sonar-gate.sh` hasta obtener `PASS`.
- **Prohibido** saltarse el gate con `git push --no-verify` o `git commit --no-verify`.
- **Prohibido** suprimir reglas con `NOSONAR` sin justificación técnica aprobada.
- **Prohibido** excluir código real de producción en `vite.config.ts` o `sonar-project.properties` para inflar artificialmente la cobertura. Solo se excluyen dependencias, salidas de build, archivos de pruebas/setup y declaraciones `.d.ts`.
- **Nunca** copiar, imprimir ni commitear `SONAR_TOKEN`, `sonar.token`, `sonar.password` ni el archivo `.env` del servidor SonarQube.
- **No** definir `sonar.branch.name` en `sonar-project.properties` (SonarQube Community Build soporta una sola rama).

### Hooks de Git y compromiso de velocidad

- La suite unitaria de `tu-chauchera-web` tarda **~18s** (> 15s), por lo que **no** se sobrecarga `pre-commit` con el análisis completo de SonarQube.
- El gate se bloquea automáticamente antes de cada `git push` mediante `.githooks/pre-push` (`git config core.hooksPath .githooks`).
- La ejecución antes de `git commit` es obligatoria por esta regla del repositorio/agente.
