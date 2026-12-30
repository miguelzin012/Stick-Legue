# Stick League 3D — publicação online

## Hospedar gratuitamente no Render

1. Crie uma conta em https://render.com/.
2. Crie um repositório no GitHub e envie para ele os arquivos desta pasta:
   `index.html`, `style.css`, `game.js`, `server.js`, `package.json` e `render.yaml`.
3. No Render, escolha **New + → Blueprint** e conecte o repositório.
4. O Render detectará `render.yaml`. Confirme a criação do serviço.
5. Aguarde o deploy e abra o endereço HTTPS gerado pelo Render.
6. Compartilhe esse mesmo endereço com os amigos. Todos devem abrir o site e usar o mesmo código de sala.

O servidor e o site são servidos pelo mesmo serviço Node.js. O cliente usa `io()` para conectar automaticamente ao mesmo domínio, então não é necessário editar o endereço do Socket.io.

## Testar localmente

Requer Node.js instalado:

```bash
npm install
npm start
```

Abra http://localhost:3000.

## Observações

- O modo offline continua funcionando sem iniciar o servidor Node.js, desde que o navegador consiga carregar o Three.js pela CDN.
- O plano gratuito do Render pode suspender o serviço após inatividade; a primeira conexão depois disso pode demorar enquanto ele acorda.
- Este é um protótipo multiplayer. Para partidas públicas estáveis, será necessário testar e reforçar validação de estado, sincronização e tratamento de desconexões.
