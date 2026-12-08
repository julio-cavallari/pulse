# Modelos 3D do prontuário

## `corpo.glb` — corpo inteiro

Arquivo: `corpo.glb` (cópia sem alterações de `model/ecorche.meshopt.glb`).

Écorché (github.com/Charleeh/ecorche), CC BY-SA 4.0. Based on BodyParts3D,
© The Database Center for Life Science, CC BY 4.0, and Z-Anatomy by Gauthier
Kervyn, CC BY-SA 4.0.

O modelo segue a licença CC BY-SA 4.0 (ver LICENCA-ECORCHE.md). O código do
Pulso continua MIT.

---

## `arcada.glb` — arcada dentária

Derivado de **BodyParts3D / Anatomography 4.3**, © The Database Center for Life
Science (DBCLS), sob **CC BY-SA 2.1 Japan**.

Cadeia de origem:

1. **DBCLS — BodyParts3D / Anatomography 4.3** (object set 4.3, ontologia FMA3.0).
   <https://lifesciencedb.jp/bp3d/> — dados de contorno sob CC BY-SA 2.1 Japan.
2. **OrganUI — `organui/teeth-3d`** (recorte de 33 estruturas; vídeo em
   <https://github.com/organui/teeth-3d>). O código do projeto é MIT; o modelo é
   CC BY-SA 2.1 JP.
3. **Pulso** — este derivado.

### Modificações feitas pelo Pulso

- 33 materiais unificados em 3 (`tooth`, `gum`, `bone`), com cor e rugosidade
  padronizadas pela paleta clínica.
- Escala normalizada: a arcada passou a medir 55 mm de largura inter-molar, com
  1 unidade = 1 metro.
- Geometria centralizada na origem.
- `extras.fdi` (número FDI) e `extras.kind` (`tooth`/`gum`/`bone`) gravados em
  cada nó.
- Compressão `EXT_meshopt_compression` + `KHR_mesh_quantization`
  (1,45 MB → 464 KB, sem descarte de triângulos).

O desvio máximo introduzido pela quantização foi medido em **2,6 µm** — abaixo
da resolução de qualquer visualização clínica.

### Licença

`arcada.glb` é distribuído sob **CC BY-SA 2.1 Japan**, igual ao original. O
código do Pulso continua MIT; a licença do asset não contamina a aplicação, mas
exige a atribuição acima e a manutenção da mesma licença no arquivo derivado.

O asset **não contém terceiros molares** (FDI 18, 28, 38, 48) nem dentição
decídua — limitação da fonte, coberta pelo odontograma 2D.

Reconstruir: `node scripts/build-arcada.mjs --src /caminho/teeth.glb`
(origem em `organui/teeth-3d`, `public/models/teeth.glb`).
