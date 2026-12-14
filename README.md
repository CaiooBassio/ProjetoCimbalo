# Címbalo

App em React Native e Expo para organizar o repertório, os integrantes e as escalas de um grupo de louvor no Android e iOS.

## Configurar o Supabase

1. Use o esquema configurado passo a passo no Supabase, com o catálogo do grupo, os convites reutilizáveis e as funções da tabela abaixo. Os arquivos de supabase/migrations registram a versão anterior do esquema. Para habilitar a edição do próprio nome, execute supabase/manual/allow-profile-name.sql no SQL Editor.
2. Em **Authentication → Sign In / Providers → Email**, habilite o provedor **Email** e desative **Confirm email**. Assim, o Supabase inicia a sessão assim que o cadastro termina.
3. Copie `.env.example` para `.env` e preencha `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` com os valores do projeto. Use a chave pública **Publishable**. A chave **Secret** e a chave **service_role** devem ficar no servidor.

### Conexões do app

| Fluxo | Supabase |
| --- | --- |
| Login e cadastro | Auth por e-mail e senha |
| Grupos e integrantes | worship_groups e group_members. O perfil atualiza apenas name |
| Criar grupo | create_worship_group(group_name, member_name) |
| Convites reutilizáveis | issue_worship_invite(target_group) e join_worship_group(invite_code, member_name) |
| Catálogo por grupo | group_instruments. Integrantes leem e a liderança cadastra ou edita |
| Repertório e PDFs | songs e bucket privado song-pdfs |
| Escalas | schedules, schedule_songs, schedule_members e schedule_member_instruments. A função save_worship_schedule recebe song_ids e assignments |

## Executar

```sh
npm ci
npm start
```

Para testar a visualização de PDF, use uma build nativa, com `npx expo run:android` para Android ou `npx expo run:ios` no Mac com Xcode. O leitor nativo de PDF requer essa build. No Expo Go compatível com o SDK do projeto, é possível explorar a navegação e baixar um PDF já anexado. Para experimentar a navegação sem configurar o Supabase, escolha **Explorar demonstração** na primeira tela.

`npm run check` verifica o TypeScript.

## Cadastro e escala

1. A pessoa responsável cria uma conta e escolhe **Criar grupo**. Ela informa o nome do grupo e seu nome. A conta que cria o grupo recebe o papel de liderança.
2. Em **Integrantes**, a liderança pode compartilhar o mesmo código com vários integrantes durante sete dias. Em **Instrumentos e funções**, ela cadastra ou renomeia opções do catálogo, como Teclado e Voz.
3. A pessoa convidada cria sua própria conta e escolhe **Entrar com convite**. Ao informar seu nome, já fica disponível para a escala.
4. Em **Músicas**, a liderança cadastra título, cantor ou banda, tom e referência opcional do YouTube ou Spotify. Letra e cifra são anexadas como PDFs separados, com até 50 MB cada. Integrantes podem abrir os PDFs na tela da música e baixar o arquivo. No Android, escolha a pasta de destino. No iOS, selecione **Salvar em Arquivos** na folha do sistema.
5. Em **Escalas**, selecione um dia no calendário para consultar a programação de manhã, tarde e noite. Qualquer integrante pode criar, editar ou excluir as escalas do próprio grupo. Para salvar, escolha o ministrante entre os integrantes cadastrados. Ele entra automaticamente na equipe da escala. O repertório pode ficar vazio, aceitar músicas repetidas e ser preenchido depois. Cada participante pode receber mais de uma opção do catálogo.
6. Em **Grupos e conta**, cada pessoa pode trocar de grupo ou atualizar seu perfil. Os integrantes podem consultar as músicas e escalas dos grupos em que se cadastraram.

O Supabase Auth mantém a sessão e as políticas de acesso isolam os dados por grupo. A atualização de uma escala e suas associações ocorre na mesma transação do banco.


## Distribuição

Antes de publicar, configure os identificadores Android e iOS em `app.json` para as suas contas de desenvolvedor. Gere as builds usando EAS Build ou o fluxo nativo do Expo.
