const { Telegraf } = require("telegraf");
const Markup = require('telegraf/markup')
const { message } = require("telegraf/filters");
const db = require("./db");
const { searchGames } = require("./fuzzy");

const bot = new Telegraf(process.env.BOT_TOKEN);

bot.start((ctx) => {
    const userId = ctx.from.id;
    const subCount = db.prepare("SELECT COUNT(*) AS c FROM subscriptions WHERE user_id = ?").get(userId).c;
    ctx.reply("Welcome! Send me a game name to search.", Markup.inlineKeyboard([
        [Markup.button.callback(`My Subs (${subCount})`, 'list_subs')]
    ]));
});

bot.on(message("text"), async (ctx) => {
    const query = ctx.message.text.trim();
    const results = searchGames(query).slice(0, 5);

    if (results.length === 0) {
        return ctx.reply("No matches found. Try again.");
    }

    // Send a media group if images exist, otherwise a single message with buttons
    for (const game of results) {
        const caption = `${game.name}${game.price ? ` - (${game.price}€)` : ""}`;
        const img = game.image ? game.image : `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${game.id}/capsule_616x353.jpg`;
        try {
            await ctx.replyWithPhoto({ url: img },
            { 
                caption: caption,
                ...Markup.inlineKeyboard([ 
                    Markup.button.callback('Select', `select_${game.id}`),
                    // Markup.button.callback('More Info', `info_${game.id}`)
                ]) 
            });
        } catch (error) {
            // console.error("Error sending photo:", error);
            // send fallback message
            await ctx.reply(caption, Markup.inlineKeyboard([
                [Markup.button.callback("Select", `select_${game.id}`)]
            ]));
        }
    }
    const userId = ctx.from.id;
    const subCount = db.prepare("SELECT COUNT(*) AS c FROM subscriptions WHERE user_id = ?").get(userId).c;
    await ctx.reply("Be more specific 🔍 or search for another game", Markup.inlineKeyboard([
        [Markup.button.callback(`My Subs (${subCount})`, 'list_subs')]
    ]));
});

// List subscriptions
bot.action('list_subs', async (ctx) => {
    const userId = ctx.from.id;
    const subs = db.prepare(`SELECT g.id, g.name, g.price, g.image FROM subscriptions s JOIN games g ON g.id = s.game_id WHERE s.user_id = ? LIMIT 20`).all(userId);
    if (!subs.length) {
        await ctx.editMessageText('You have no subscriptions. Search for a game to subscribe!');
        return ctx.answerCbQuery();
    }
    ctx.answerCbQuery();
    for (const game of subs) {
        const caption = `${game.name}${game.price ? ` - (${game.price}€)` : ''}`;
        const img = game.image ? game.image : `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${game.id}/capsule_616x353.jpg`;
        try {
            await ctx.replyWithPhoto({ url: img }, {
                caption,
                ...Markup.inlineKeyboard([
                    Markup.button.callback('Unsubscribe', `unsub_${game.id}`)
                ])
            });
        } catch (e) {
            await ctx.reply(caption, Markup.inlineKeyboard([[Markup.button.callback('Unsubscribe', `unsub_${game.id}`)]]));
        }
    }
    await ctx.reply('Search to add more games to your subscriptions.');
});

bot.action(/unsub_(\d+)/, (ctx) => {
    const gameId = ctx.match[1];
    const userId = ctx.from.id;
    db.prepare('DELETE FROM subscriptions WHERE user_id = ? AND game_id = ?').run(userId, gameId);
    const subCount = db.prepare("SELECT COUNT(*) AS c FROM subscriptions WHERE user_id = ?").get(userId).c;
    ctx.reply('Send me a game name to search.', Markup.inlineKeyboard([[Markup.button.callback(`My Subs (${subCount})`, 'list_subs')]]));

});

bot.action('back_home', (ctx) => {
    const userId = ctx.from.id;
    const subCount = db.prepare("SELECT COUNT(*) AS c FROM subscriptions WHERE user_id = ?").get(userId).c;
    ctx.reply('Send me a game name to search.', Markup.inlineKeyboard([[Markup.button.callback(`My Subs (${subCount})`, 'list_subs')]]));
    ctx.answerCbQuery();
});

// Handle selection
bot.action(/select_(\d+)/, (ctx) => {
    const gameId = ctx.match[1];
    const userId = ctx.from.id;

    db.prepare("INSERT INTO subscriptions (user_id, game_id) VALUES (?, ?)").run(userId, gameId);
    const subCount = db.prepare("SELECT COUNT(*) AS c FROM subscriptions WHERE user_id = ?").get(userId).c;
    ctx.reply('✅ Subscription added!', Markup.inlineKeyboard([[Markup.button.callback(`My Subs (${subCount})`, 'list_subs')]]));
    ctx.answerCbQuery();
});

// Cancel
bot.action("cancel", (ctx) => {
    ctx.reply("❌ Cancelled. Send a new search term.");
    ctx.answerCbQuery();
});

function launchBot() {
    bot.launch();
    console.log("Telegram bot is running...");
}

module.exports = { launchBot };
