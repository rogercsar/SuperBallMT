# Modelos 3D de Personagens (Studio Mannequin)

Copie os arquivos `.glb` ou `.gltf` da pasta:
`J:\Emuga\Modelos3D\personagens`

para esta pasta (`public/models/personagens/`), por exemplo:
- `player.glb` (modelo principal dos jogadores)
- `goalkeeper.glb` (opcional, fallback para `player.glb`)
- `referee.glb` (opcional, fallback para `player.glb`)

Enquanto os arquivos `.glb` não estiverem presentes, o `AssetLoader.ts` e o `PlayerModel.tsx`
utilizam automaticamente o manequim procedural articulado com suporte completo às cores
de camisa, calção, meião e animações de corrida/chute.
