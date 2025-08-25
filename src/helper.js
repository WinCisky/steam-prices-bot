const endpointGames = "https://api.steampowered.com/IStoreService/GetAppList/v1/";
const endpointGameImage = "https://store.steampowered.com/points/heroimage"
const endpointGamesPrice = "https://store.steampowered.com/api/appdetails";

import db from './db.js';

async function fetchGames(if_modified_since = null, last_appid = null, max_results = 10000) {
    const getParams = {
        key: process.env.STEAM_API_KEY,
        include_games: true,
        include_dlc: false,
        include_software: false,
        include_videos: false,
        include_hardware: false
    };
    if (if_modified_since) getParams.if_modified_since = if_modified_since;
    if (last_appid) getParams.last_appid = last_appid;
    if (max_results) getParams.max_results = max_results;

    console.log("Fetching games from Steam API with params:", last_appid);

    const queryString = new URLSearchParams(getParams).toString();
    const response = await fetch(`${endpointGames}?${queryString}`, {
        method: "GET",
        headers: {
        "Content-Type": "application/json"
        }
    });
    const data = await response.json();
    // {
    //   "response": {
    //     "apps": [
    //       {
    //         "appid": 10,
    //         "name": "Counter-Strike",
    //         "last_modified": 1745368572,
    //         "price_change_number": 29993100
    //       },
    //       {
    //         "appid": 20,
    //         "name": "Team Fortress Classic",
    //         "last_modified": 1745368565,
    //         "price_change_number": 29993100
    //       },
    //       ...
    //     ],
    //     "have_more_results": true,
    //     "last_appid": 505080
    //   }
    // }


    if (!data.response || !data.response.apps) {
        // print response headers
        console.error("Invalid response from Steam API:", data, "headers:", response.headers, "body:", await response.text());
        return null;
    }
    const apps = data.response.apps;

    // Insert or update games in the database
    const insert = db.prepare(
        "INSERT OR IGNORE INTO games (id, name, last_modified, price_change_number, to_update) VALUES (?, ?, ?, ?, true)"
    );

    const insertMany = db.transaction((games) => {
        for (const game of games) {
            insert.run(game.appid, game.name, game.last_modified, game.price_change_number);
        }
    });

    insertMany(apps);

    if (data.response.have_more_results) {
        return data.response.last_appid;
    }
    return null;
}

async function fetchGameImage(appid) {
    const response = await fetch(`${endpointGameImage}?appid=${appid}`);
    const data = await response.json();
    // {
    //     "img_url": "https://cdn.akamai.steamstatic.com/steam/apps/440/capsule_616x353.jpg?t=1592263852"
    // }
    if (!data || !data.img_url) {
        console.error("Failed to fetch game image:", data);
        return null;
    }
    return data.img_url;
}

async function fetchGamesPrice(games) {
    const appids = games.map(g => g.id).join(',');
    const response = await fetch(`${endpointGamesPrice}?appids=${appids}&filters=price_overview`);
    const data = await response.json();
    // {
    //     "10": {
    //         "success": true,
    //         "data": {
    //         "price_overview": {
    //             "currency": "EUR",
    //             "initial": 819,
    //             "final": 819,
    //             "discount_percent": 0,
    //             "initial_formatted": "",
    //             "final_formatted": "8,19€"
    //         }
    //         }
    //     },
    //     "20": {
    //         "success": true,
    //         "data": {
    //         "price_overview": {
    //             "currency": "EUR",
    //             "initial": 499,
    //             "final": 499,
    //             "discount_percent": 0,
    //             "initial_formatted": "",
    //             "final_formatted": "4,99€"
    //         }
    //         }
    //     },
    //     ...
    // }
    const prices = {};

    for (const appid of Object.keys(data)) {
        if (data[appid].success) {
            prices[appid] = data[appid].data.price_overview ? data[appid].data.price_overview.final / 100 : 0;
        } else {
            prices[appid] = null;
        }
    }
    return prices;
}

export async function updateGames() {
    // get the last modified timestamp
    const lastModified = db.prepare("SELECT MAX(last_modified) FROM games").get();
    if (!lastModified) {
        console.error("Failed to get last modified timestamp from database.");
        return;
    }
    console.log("Last modified timestamp:", lastModified);
    const lastModifiedTimestamp = lastModified["MAX(last_modified)"];
    
    let lastAppId = null;
    do {
        lastAppId = await fetchGames(lastModifiedTimestamp, lastAppId, 50000);
        // wait 60 seconds
        await new Promise(resolve => setTimeout(resolve, 60000));
    } while (lastAppId !== null);
}

export async function updateGamesImages() {
    // get 10 games without image
    const games = db.prepare("SELECT * FROM games WHERE image IS NULL LIMIT 10").all();
    for (const game of games) {
        const image = await fetchGameImage(game.id);
        if (image) {
            db.prepare("UPDATE games SET image = ? WHERE id = ?").run(image, game.id);
        }
    }
}

export async function updateGamesPrices() {
    // get 100 games to update prices
    const games = db.prepare("SELECT * FROM games WHERE to_update = true LIMIT 100").all();
    const prices = await fetchGamesPrice(games);
    for (const game of games) {
        const price = prices[game.id];
        if (price) {
            db.prepare("UPDATE games SET price = ?, to_update = false WHERE id = ?").run(price, game.id);
        }
    }
}
