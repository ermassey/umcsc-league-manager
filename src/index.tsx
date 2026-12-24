import React from 'react';
import {createRoot} from 'react-dom/client';
import './styles/index.css';

import Main from "./components/Main"

import PlayerList from './logic/PlayerList'
import {Week} from './logic/Week';
import {getAppSettings, getPlayerJSON} from './logic/FileHandler';
import {createDefaultAppSettings, type AppSettings} from './logic/AppSettings';
import {HashRouter as Router,} from "react-router-dom"

declare global {
    interface Window {
        filesys: {
            readFile: (filepath: string) => Promise<BufferSource>;
            saveFile: (data: string) => Promise<void>;
            saveScoringLog: (data: string) => Promise<void>;
            saveCSVFile: (data: string) => Promise<void>;
            saveBackup: (data: string, filename?: string) => Promise<void>;
            loadBackup: () => Promise<BufferSource | null>;
            loadSettings: () => Promise<BufferSource | null>;
            saveSettings: (data: string) => Promise<void>;
            savePlayerFile: (data: string) => Promise<void>;
            loadPlayerFile: () => Promise<BufferSource | null>;
        }
    }
}

Promise.all([getPlayerJSON(), getAppSettings()])
    .then(async ([jsonData, settings]) => {
        if (jsonData === null) {
            throw new Error("Something went wrong when generating the player list");
        }
        const loadedSettings = settings ?? createDefaultAppSettings();
        if (settings === null) {
            await window.filesys.saveSettings(JSON.stringify(loadedSettings));
        }
        renderMain(new PlayerList(jsonData), loadedSettings);
    })
    .catch(renderStartupError);

function renderStartupError(error: unknown) {
    console.error("Could not load league manager data", error);
    const rootElement = document.getElementById('root');
    if (!rootElement) {
        throw new Error('Root element was not found');
    }

    createRoot(rootElement).render(
        <main role="alert" style={{padding: "32px", fontFamily: "sans-serif"}}>
            <h1>Could not load league manager data</h1>
            <p>{error instanceof Error ? error.message : String(error)}</p>
        </main>
    );
}


function renderMain(pl: PlayerList, settings: AppSettings) {
    var week = new Week(pl); 
    const rootElement = document.getElementById('root');
    if (!rootElement) {
        throw new Error('Root element was not found');
    }

    createRoot(rootElement).render(
        <React.StrictMode>
            <Router>
                <Main inweek={week} settings={settings}/>
            </Router>
        </React.StrictMode>
      );
}
