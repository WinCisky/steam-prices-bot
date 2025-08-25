import 'dotenv/config';
import cron from 'node-cron';
import { launchBot } from './bot.js';
import { 
    updateGamesPrices,
    updateGamesImages,
    updateGames
} from './helper.js';

// await updateGames();
cron.schedule('0/10 * * * *', async () => {
    await updateGames();
});

cron.schedule('* * * * *', async () => {
    await updateGamesPrices();
    await updateGamesImages();
});

launchBot();