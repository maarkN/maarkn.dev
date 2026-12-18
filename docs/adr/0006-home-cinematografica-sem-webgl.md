---
status: accepted
---

# Home cinematográfica sem WebGL, com motor de movimento próprio

O ADR 0001 pôs atrás da home uma projeção de partículas em WebGL puro, para caber no teto de 60 kB de JavaScript próprio e na nota mínima de 95. O redesign N1 troca a home inteira: em vez de partículas, cenas de Fórmula 1 e de aviação feitas de imagens, em que a rolagem move câmera, pista e carro, abre a cabine do avião e fixa seções na tela. Nada disso pede WebGL, e o público e os limites continuam os mesmos: o recrutador que abre o site uma vez, no celular.

Decidimos tirar a projeção e animar com um motor próprio, sem dependência, portado do protótipo: um quadro por `requestAnimationFrame` só quando a rolagem, o tamanho da tela ou uma interação pedem, todas as leituras de geometria antes das escritas, e só `transform` e `opacity`. O que é ciclo fixo (luz traseira, fluxo de ar, ondas do som) fica em CSS, e a troca de página usa View Transitions onde o navegador suporta. O Rádio e o áudio chegam por `import()` na primeira vez em que alguém os abre; as demos do telefone, quando alguém abre um app ou quando a seção de projetos se aproxima da tela, para a abertura parecer imediata.

## Considered Options

- **GSAP com ScrollTrigger.** Resolve fixação e cenas ligadas à rolagem, mas o núcleo e o ScrollTrigger somam 46 kB gzip (28,5 e 18,0 kB na versão 3.15): três quartos do orçamento antes de qualquer seção.
- **Motion (`motion/react`).** Integra com React, mas o ADR 0001 o mediu em 47 kB no protótipo de então, e as partes leves (`animate` sobre WAAPI) não cobrem a câmera da largada, que soma no mesmo quadro a posição da rolagem, a velocidade dela e a animação da largada.
- **Animações guiadas por rolagem em CSS (`animation-timeline`).** Zero JavaScript e fora da thread principal, mas sem suporte em parte do `browserslist` (Safari anterior ao 26, Chrome anterior ao 115) e sem como exprimir o velocímetro, que depende da velocidade da rolagem.
- **Lenis para suavizar a rolagem.** Leve (6,9 kB gzip), mas troca a rolagem nativa por uma interpolada, o que mexe no teclado, nas âncoras, na rolagem restaurada e no movimento reduzido. A fluidez do protótipo vem de escrever só `transform` e `opacity`, não de suavizar a entrada.

## Consequences

- Substitui o ADR 0001. A projeção, a linha-guia e o voo das tags saem do site, e o protótipo com Three.js deixa de ser referência; a volta para Three.js prevista lá não se aplica mais.
- O orçamento da spec `site-seo-performance` continua: 60 kB gzip para o JavaScript próprio da home, agora somados o motor de movimento e a interação das seções. O que só abre por clique (Rádio, áudio, busca) não é baixado até ser aberto, e as demos esperam um app aberto ou a seção de projetos perto da tela: nenhuma delas conta na carga da home.
- O motor é código nosso: a matemática de cada cena fica pura e testada, e mudar uma cena é mudar uma função.
- Se uma cena futura pedir o que o motor não faz (física, 3D de verdade), a escolha volta a um ADR novo, com o orçamento revisto na mesma change.
