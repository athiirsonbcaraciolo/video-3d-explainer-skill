# video-3d-explainer-skill

Skill de agente para produzir **vídeos explicativos 3D sem aparecer** — o formato "como X é construído / como X funciona" — com cenas 3D de verdade (Three.js), renderização determinística e portões de qualidade que pegam os defeitos *antes* de um render caro.

Nasceu de falhas reais de produção: um explicativo de 100 segundos que levou ~7 horas e foi rejeitado como impossível de assistir, depois reconstruído em torno de mecanismos, não de conselhos. Cada regra aqui existe porque quebrá-la gerou um bug visível.

## Por que isso existe

Agentes de IA escrevem código de cena bem, mas não sabem dizer se o resultado *parece certo*. Os dois modos de falha que esta skill corrige:

1. **Iteração lenta** — a primeira vez que alguém olha a cena é depois do render completo. Um render de teste de 12 segundos pode custar 15 minutos; um frame parado do mesmo momento custa ~2 minutos e pega os mesmos bugs.
2. **Verificação falsa** — "movimento confirmado: diff médio de pixel 4.45" é satisfeito só pelo movimento da câmera, com o personagem congelado. Número não é prova; olho é.

## O pipeline

| Etapa | O que acontece | Portão |
|---|---|---|
| A. Intake | Público, objetivo, gancho, duração, CTA — perguntado, não chutado | — |
| B. Brief | Roteiro completo + plano visual beat a beat + timing sheet | Aprovação humana antes de qualquer código de cena |
| C. Stills primeiro | Um frame por beat (mín. 5), lido com olho humano; fiscal de cena varre a timeline atrás de colisão/enquadramento | **Nenhum render de vídeo até stills + fiscal passarem** |
| D. Build | Um mundo 3D contínuo, `renderAt(t)` determinístico, objetos aterrados, personagens articulados | Biblioteca de assets, nunca modelar à mão por vídeo |
| E. Renders por segmento | Segmento do gancho → segmento herói → render completo em chunks retomáveis | Máx. 2 re-renders por segmento, depois repensar |
| F. QA visual | Frames do MP4 final conferidos numa checklist de olho humano | **Auditor ≠ construtor** |
| G. Entrega | MP4 + stills + relatório honesto de defeitos | Nunca postar sem ser pedido |

## Regras centrais

- **3D de verdade, não imagem plana deslizando.** PNG balançando na tela não é andar. Personagens têm articulações e ciclo de caminhada real.
- **Tempo determinístico.** Cada frame é função pura de `t`. Nada de `Date.now()`, `Math.random()` no render ou estado acumulado. Qualquer frame pode ser re-renderizado igualzinho.
- **Aterrar tudo.** Objetos são posicionados por matemática de bounding box (`groundObject`, `stackOnTop`), nunca no olho com `position.y`. É no olho que cano fica flutuando no ar.
- **Construir com a fala.** Cada elemento aparece/age na palavra falada, com timings reais palavra a palavra — nunca estimados.
- **História antes dos objetos.** Todo objeto precisa de um motivo pra estar ali e uma causa que o colocou ali. Caminhão betoneira despeja do chão, ao lado da forma — nunca em cima de uma parede crescendo.
- **O payoff é mostrado, não afirmado.** Se o roteiro diz "a cidade acende", o frame mostra a cidade acendendo de verdade — encenado como plano próprio, com antes/depois visível.
- **Diff de pixel não é verificação.** Ele prova que a câmera se mexeu. Só isso.

## O que tem aqui

- [`SKILL.md`](SKILL.md) — a skill em si, pronta pra pasta de skills do agente
- [`docs/workflow.md`](docs/workflow.md) — as 7 etapas em detalhe, com regras de parada
- [`docs/qa-checklist.md`](docs/qa-checklist.md) — checklist de olho humano pros stills e frames finais
- [`docs/lessons-learned.md`](docs/lessons-learned.md) — o registro de falhas por trás de cada regra
- [`templates/beat-sheet.md`](templates/beat-sheet.md) — por plano: O QUÊ / POR QUÊ / O QUE O ESPECTADOR ENTENDE
- [`templates/timing-sheet.md`](templates/timing-sheet.md) — beats, tempos das palavras-chave e planos num contrato só
- [`fiscal/`](fiscal/README.md) — **fiscal de cena**: validador Node sem dependência que varre a timeline antes do render e aponta colisão (máquina dentro do muro, pé dentro da cama), nascimento dentro de peça, texto/rótulo cobrindo assunto, enquadramento e sync com a narração, com frames e correção em metros; 17 testes de resposta conhecida
- [`docs/scene-fiscal.md`](docs/scene-fiscal.md) — desenho do fiscal: contrato de cena, matriz de pares anti-ruído, exceções com escopo, amostragem adaptativa, pacotes por estilo, limites conhecidos

## Licença

[MIT](LICENSE)
