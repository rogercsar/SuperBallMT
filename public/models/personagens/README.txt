# Modelos 3D de Personagens

Esta pasta contém o modelo base utilizado por todos os papéis (`player`, `goalkeeper`, `referee`) em `src/game/AssetLoader.ts`:

- `studio-mannequin.glb` (manequim articulado com animações de `idle` e `run`)

Os uniformes (`sports-jersey.glb`, `t-shirt.glb`, `athletic-shorts.glb`, `football-cleat.glb`) ficam em `public/models/uniformes/` e são anexados dinamicamente aos ossos do esqueleto.

Caso `studio-mannequin.glb` não esteja disponível, o `PlayerModel.tsx` utiliza automaticamente o manequim procedural articulado com cores do time.
