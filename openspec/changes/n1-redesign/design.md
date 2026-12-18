## Contexto

<!-- Escrito pelos agentes de especificação. -->

## Decisões

Esta seção foi escrita pela sessão principal. As decisões D1 a D4 vieram de Marco em 2026-12-18, por pergunta direta (AskUserQuestion). As outras são propostas da sessão principal: reversíveis, sem perda de dado, a revisar no QA final de Marco.

### De Marco (2026-12-18)

- **D1. Um visual só no site público.** O site segue o protótipo v5: fundo escuro e seções claras ("papel"). Não há seletor de tema no site. Pergunta: "Temas do site público: o protótipo v5 tem um visual único (escuro com seções claras tipo "paper"). O site atual tem 3 temas (dusk, light, dracula) com seletor. O que fazer?" Resposta: "Visual único do v5 (Recomendado)". O backoffice e a Versão CLI continuam como estão.
- **D2. N1 é a marca.** Pergunta: "Marca: o protótipo usa o logo laranja "N1". O site atual usa o "M" holográfico (MARK) no topo, nos favicons e nos cartões de compartilhamento (OG). Trocar?" Resposta: "N1 em tudo (Recomendado)". O N1 vai para o topo, os favicons, os ícones de tela de início e os cartões de compartilhamento do site. A Versão CLI mantém o visual dela.
- **D3. Imagens.** Pergunta: "O repositório é público. As imagens do protótipo (carro visto de cima, cockpits de F1 e de avião, cabine, interfone, hangar, capacete, wallpaper do iPhone, carro na pista) e a sua foto (pilot.jpg) podem ser publicadas nele? Elas foram geradas por você/IA ou são suas?" Resposta: "Sim, todas podem". Entram otimizadas.
- **D4. Todas as páginas públicas no novo visual.** Pergunta: "O protótipo cobre a home. Quais páginas públicas entram no redesign? […]" Resposta: "Todas no novo visual (Recomendado)". A home segue fiel ao v5. Projetos, carreira, resumo, notas, links e a página de não encontrado usam a mesma linguagem.

### Propostas da sessão principal (a revisar no QA final)

- **D5. Rádio.** O Rádio é a assistente que já existe (`/api/chat`, mesmos limites e mesmo formato de resposta), com duas personas. Cada conversa sorteia uma: o controlador de voo da central de Goiânia ou o engenheiro de corrida. A saudação muda com a hora do dia, o nome do visitante é opcional, e a linguagem é a de quem não conhece aviação nem automobilismo. Sem chave de modelo, cada persona tem a própria resposta simulada. Origem: pedido de Marco na sessão de 2026-12-18 que gerou o protótipo ("Quero manter meu chatbot/agente no site […] Ele deve ter duas personalidades que ativam aleatoriamente quando a pessoa inicia o chat"). O protótipo usa respostas locais só por ser protótipo.
- **D6. Contato.** O formulário de verdade (`submitContact`, com o limite de uma mensagem por minuto que a Versão CLI também usa) abre numa janela "Escrever mensagem". O e-mail continua visível e copiável. Não há rascunho por `mailto:`.
- **D7. Idioma e endereços.** O idioma continua na rota, e a troca recarrega o documento (`LanguageLink`). As âncoras da home usam ids em inglês nas duas línguas. `#about`, `#projects` e `#contact` continuam resolvendo.
- **D8. Movimento.** O motor de movimento não tem dependências. É o `motion.js` do protótipo portado: um quadro por `requestAnimationFrame` só quando algo pede, e só `transform` e `opacity`. As demos do telefone, o Rádio e o áudio chegam por `import()` dinâmico. O limite de 60 kB gzip para o JavaScript da home continua. A troca de página usa View Transitions onde o navegador suporta. A projeção WebGL sai, e o ADR 0006 substitui o ADR 0001.
- **D9. Namespace.** O site novo vive em `src/components/n1/**` e `src/lib/n1/**`, com os tokens em `src/app/n1.css` sob a classe `.n1-root`. `src/components/holo/**`, os três temas e `src/app/site.css` ficam para o backoffice, que os importa.
- **D10. Demos do telefone.** As telas de Remote Harness, Dermagenix e DoctorX ficam no código, com dados fictícios, no idioma de cada app: Remote Harness em inglês, Dermagenix e DoctorX em português. O texto em volta (a lista e o painel do caso) vem dos dicionários, e cada app leva à página do projeto. O AGENTS.md registra essa exceção.
- **D11. Talk+.** As rotas são ilustrativas e ficam nos dicionários, em PT e EN. "Executar exemplo" só simula a resposta, e a seção avisa que aquilo não é o contrato oficial da API.
- **D12. Trajetória.** "Carreira" vem de `src/lib/timeline.ts`. "Consultoria" e "Autorais" vêm dos projetos (banco, ou o seed quando não há banco).
- **D13. Textos.** A copy pode melhorar, mas não pode inventar fatos nem números. As fontes são o repositório, `~/workspaces/Career/` e o protótipo.
- **D14. Som e movimento reduzido.** O som começa desligado (Web Audio). O movimento reduzido segue o sistema e o botão do rodapé. O script de boot, que continua único, aplica a preferência antes da primeira pintura.
- **D15. Busca.** A busca do site continua, com um botão no cabeçalho e o atalho de teclado, numa janela no visual N1.

<!-- Os agentes de especificação acrescentam abaixo as decisões técnicas (alternativas, migração, desempenho), sem alterar esta seção. -->
