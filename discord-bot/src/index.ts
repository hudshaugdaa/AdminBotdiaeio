import {
  Client,
  GatewayIntentBits,
  Events,
  REST,
  Routes,
  Collection,
  type Interaction,
  type GuildMember,
} from "discord.js";

import * as painelCmd from "./commands/painel.js";
import * as filaCmd from "./commands/fila.js";
import * as dashboardCmd from "./commands/dashboard.js";
import * as suporteCmd from "./commands/suporte.js";
import * as muteCmd from "./commands/mute.js";
import * as desmuteCmd from "./commands/desmute.js";
import * as salaCmd from "./commands/sala.js";
import * as partidaCmd from "./commands/partida.js";
import * as removerCmd from "./commands/remover.js";
import * as helpCmd from "./commands/help.js";

import { handleButton } from "./handlers/buttons.js";
import { handleModal } from "./handlers/modals.js";
import { ROLE_IDS } from "./config.js";

const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.DISCORD_GUILD_ID;

if (!TOKEN) {
  console.error("❌ DISCORD_TOKEN não configurado!");
  process.exit(1);
}

const commands = [
  painelCmd,
  filaCmd,
  dashboardCmd,
  suporteCmd,
  muteCmd,
  desmuteCmd,
  salaCmd,
  partidaCmd,
  removerCmd,
  helpCmd,
];

const commandMap = new Collection<string, typeof commands[0]>();
for (const cmd of commands) {
  commandMap.set(cmd.data.name, cmd);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers,
  ],
});

async function deployCommands(appId: string) {
  const rest = new REST({ version: "10" }).setToken(TOKEN!);
  const commandData = commands.map((c) => c.data.toJSON());

  try {
    if (GUILD_ID) {
      await rest.put(Routes.applicationGuildCommands(appId, GUILD_ID), {
        body: commandData,
      });
      console.log(`✅ Comandos registrados na guild ${GUILD_ID} (instantâneo)`);

      await rest.put(Routes.applicationCommands(appId), { body: [] });
      console.log("🧹 Comandos globais removidos (evita uso em DMs)");
    } else {
      await rest.put(Routes.applicationCommands(appId), { body: commandData });
      console.log("✅ Comandos registrados globalmente (pode levar até 1h)");
    }
  } catch (err) {
    console.error("❌ Erro ao registrar comandos:", err);
  }
}

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`✅ Bot online como ${readyClient.user.tag}`);
  console.log(`🆔 Application ID: ${readyClient.application.id}`);

  const inviteUrl = `https://discord.com/api/oauth2/authorize?client_id=${readyClient.application.id}&permissions=8&scope=bot+applications.commands`;
  console.log(`🔗 URL de convite (com bot+admin): ${inviteUrl}`);

  if (GUILD_ID) {
    try {
      const guild = await readyClient.guilds.fetch(GUILD_ID);
      console.log(`📋 Guild em cache: ${guild.name} (${guild.id})`);
    } catch (err) {
      console.error(`⚠️ Bot não está no servidor como membro (adicione com escopo 'bot'): ${(err as Error).message}`);
    }
  }

  await deployCommands(readyClient.application.id);

  console.log("🎮 Diario da França Bot está pronto!");
});

client.on(Events.InteractionCreate, async (interaction: Interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      const cmd = commandMap.get(interaction.commandName);
      if (!cmd) {
        await interaction.reply({ content: "❌ Comando não encontrado.", flags: 64 });
        return;
      }
      await cmd.execute(interaction);
    } else if (interaction.isButton()) {
      await handleButton(interaction);
    } else if (interaction.isModalSubmit()) {
      await handleModal(interaction);
    }
  } catch (err) {
    console.error("[InteractionCreate] Error:", err);
    const msg = { content: "❌ Ocorreu um erro ao processar sua solicitação.", flags: 64 };
    try {
      if (interaction.isRepliable()) {
        if ("replied" in interaction && (interaction.replied || interaction.deferred)) {
          await (interaction as { followUp: (m: typeof msg) => Promise<unknown> }).followUp(msg);
        } else {
          await interaction.reply(msg);
        }
      }
    } catch (replyErr) {
      console.error("[InteractionCreate] Could not reply with error:", replyErr);
    }
  }
});

client.on(Events.GuildMemberAdd, async (member: GuildMember) => {
  try {
    await member.roles.add(ROLE_IDS.MEMBRO);
    console.log(`✅ Cargo Membro atribuído a ${member.user.tag}`);
  } catch (err) {
    console.error(`❌ Erro ao dar cargo Membro para ${member.user.tag}:`, err);
  }
});

client.login(TOKEN);
