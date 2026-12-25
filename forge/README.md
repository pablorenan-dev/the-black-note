# Modelos 3D

Scripts que geram `site/models/teo.json` (Teo) e `site/models/maos.json` (as mãos de Átropos). O jogo não precisa deles para rodar, só para mudar os modelos.

## Preparar

Python 3.13, com o Blender instalado como módulo:

```bash
pip install numpy scipy bpy==5.3.1
```

A malha base, as proporções e o esqueleto vêm do MPFB2, em domínio público (CC0):

```bash
git clone https://github.com/makehumancommunity/mpfb2 forge/mpfb2
git -C forge/mpfb2 checkout 30c159e4632ce72a6c0c6ec9650987cf432608cc
```

Se ele já estiver em outra pasta, aponte a variável `MPFB2` para lá.

## Gerar

```bash
python forge/hands.py       # as mãos
python forge/coat.py        # simula o tecido do casaco, uns cinco minutos
python forge/teo_model.py   # monta o Teo já vestido e na pose de escrita
```

Com essas versões, os arquivos saem idênticos aos que estão em `site/models/`.

## Licença

Os scripts desta pasta estão sob a [GNU GPL](LICENSE), versão 3 ou posterior. O Blender exige isso de scripts publicados que usam a API dele ([FAQ do Blender](https://www.blender.org/support/faq/)). Vale para os scripts, não para os modelos que eles geram.
