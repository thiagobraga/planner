# Tasks

## 1. M1 - capability audit (`750ece12`)

- [x] 1.1 List REST routes and MCP tools
- [x] 1.2 Record event and activity coverage per mutation
- [x] 1.3 Write `matrix.md`
- [ ] 1.4 User confirms the proposed decisions in `plan.md`

## 2. Activity records (prerequisite for M2 and M3)

- [ ] 2.1 `habitService.ts`: record activity in every mutation through `runMutation` (`mutationRunner.ts`). The file has 675 lines; split before it nears 1000.
- [ ] 2.2 `collectionService.ts`: `updateCollection`, `archiveCollection`, `deleteCollection`
- [ ] 2.3 `labelService.ts`, `statusService.ts`
- [ ] 2.4 Integration tests: a token write stores `actor_type = 'token'` and the token label

## 3. M2 - habits (`47a9a60a`)

- [ ] 3.1 MCP create, update, move, archive, delete for habits and groups in `mcp/tools/habits.ts`
- [ ] 3.2 Delete reports child habits before removing them

## 4. M3 - collections (`487d2ce4`, `5f60bcfd`)

- [ ] 4.1 MCP update, reorder, reparent, archive, delete in `mcp/tools/collections.ts`
- [ ] 4.2 MCP section, label and status create, edit, delete
- [ ] 4.3 Coordinate move rules with `a1c351f5`

## 5. M4 - tasks (`7c5a9518`)

- [ ] 5.1 Resolve every "check in M4" row in `matrix.md`
- [ ] 5.2 Position, postpone, duration

## 6. M5 - verification (`ed378c3b`)

- [ ] 6.1 Read-only token, cross-user and shared-collection tests
- [ ] 6.2 Tool examples and deliberate restrictions in `README.md`

## 7. Bulk and scale

- [ ] 7.1 Request body limit (`890b02af`)
- [ ] 7.2 Rate limit per token or user (`191abf93`)
- [ ] 7.3 Due, section, status, completion in `import_markdown` (`3bb811f6`)
- [ ] 7.4 Paginated listings (`d434d3e4`)
- [ ] 7.5 Bulk update, move, complete (`fdaf4799`)
- [ ] 7.6 Cheap write verification (`e936c8a7`)
- [ ] 7.7 Import files without sending text through the model (`cf7d29ad`)
- [ ] 7.8 Background bulk spec import (`79079650`)
