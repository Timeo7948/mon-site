// NAVBAR INDICATOR
const items = document.querySelectorAll("#nav li");
const indicator = document.getElementById("indicator");

function moveIndicator(element) {
    indicator.style.width = element.offsetWidth + "px";
    indicator.style.left = element.offsetLeft + "px";
}

const active = document.querySelector("#nav li.active");
if (active) moveIndicator(active);

items.forEach(item => {
    item.addEventListener("click", () => {
        document.querySelector("#nav li.active")?.classList.remove("active");
        item.classList.add("active");
        moveIndicator(item);
    });
});

// REVEAL ANIMATION
const reveals = document.querySelectorAll(".reveal");

function revealOnScroll() {
    reveals.forEach(el => {
        const top = el.getBoundingClientRect().top;
        if (top < window.innerHeight - 100) {
            el.classList.add("visible");
        }
    });
}

window.addEventListener("scroll", revealOnScroll);
revealOnScroll();

// === SPOTIFY : DERNIER TITRE ÉCOUTÉ ===
// Crée une application sur https://developer.spotify.com/dashboard
// puis renseigne son Client ID et l'URL exacte de ce site dans les Redirect URIs.
(() => {
    const SPOTIFY_CLIENT_ID = "7d5f11f1c4014dfc8b73ff55d1864895";
    const REDIRECT_URI = window.location.origin + window.location.pathname;
    const SCOPES = "user-read-recently-played";

    const connectButton = document.getElementById("spotify-connect");
    const refreshButton = document.getElementById("spotify-refresh");
    const status = document.getElementById("spotify-status");
    const title = document.getElementById("spotify-track-name");
    const artist = document.getElementById("spotify-track-artist");
    const date = document.getElementById("spotify-track-date");
    const coverPlaceholder = document.getElementById("spotify-cover-placeholder");
    const openLink = document.getElementById("spotify-open");
    const help = document.getElementById("spotify-help");

    if (!connectButton || !status) return;

    const TOKEN_KEY = "spotify_recent_access_token";
    const REFRESH_KEY = "spotify_recent_refresh_token";
    const EXPIRY_KEY = "spotify_recent_token_expiry";

    function base64url(bytes) {
        return btoa(String.fromCharCode(...new Uint8Array(bytes)))
            .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }

    async function createChallenge(verifier) {
        const data = new TextEncoder().encode(verifier);
        return base64url(await crypto.subtle.digest("SHA-256", data));
    }

    function randomString(length = 64) {
        const bytes = crypto.getRandomValues(new Uint8Array(length));
        return Array.from(bytes, b => ("0" + b.toString(16)).slice(-2)).join("");
    }

    function setMessage(message, isError = false) {
        status.textContent = message;
        status.style.color = isError ? "#ff8b8b" : "#aab9cf";
    }

    function showTrack(item) {
        if (!item) {
            title.textContent = "Aucune écoute récente trouvée";
            artist.textContent = "Écoute quelques titres sur Spotify puis actualise.";
            date.textContent = "";
            openLink.hidden = true;
            return;
        }

        const track = item.track;
        title.textContent = track.name || "Titre inconnu";
        artist.textContent = (track.artists || []).map(a => a.name).join(", ") || "Artiste inconnu";
        date.textContent = item.played_at
            ? "Écouté le " + new Date(item.played_at).toLocaleString("fr-FR")
            : "";

        const image = track.album?.images?.[0]?.url;
        const currentCover = document.querySelector(".spotify-track .spotify-cover, .spotify-track .spotify-cover-placeholder");
        if (image) {
            const img = document.createElement("img");
            img.id = "spotify-cover";
            img.className = "spotify-cover";
            img.src = image;
            img.alt = "Pochette de " + (track.album?.name || track.name);
            currentCover?.replaceWith(img);
        } else if (currentCover) {
            currentCover.className = "spotify-cover-placeholder";
            currentCover.textContent = "♫";
            currentCover.removeAttribute("src");
            currentCover.removeAttribute("id");
            currentCover.removeAttribute("alt");
        }

        if (track.external_urls?.spotify) {
            openLink.href = track.external_urls.spotify;
            openLink.hidden = false;
        }
    }

    async function saveTokenResponse(data) {
        if (data.access_token) sessionStorage.setItem(TOKEN_KEY, data.access_token);
        if (data.refresh_token) localStorage.setItem(REFRESH_KEY, data.refresh_token);
        if (data.expires_in) {
            sessionStorage.setItem(EXPIRY_KEY, String(Date.now() + data.expires_in * 1000));
        }
    }

    async function refreshAccessToken() {
        const refreshToken = localStorage.getItem(REFRESH_KEY);
        if (!refreshToken) return null;

        const response = await fetch("https://accounts.spotify.com/api/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                client_id: SPOTIFY_CLIENT_ID,
                grant_type: "refresh_token",
                refresh_token: refreshToken
            })
        });
        if (!response.ok) throw new Error("Impossible de renouveler la connexion Spotify.");
        const data = await response.json();
        await saveTokenResponse(data);
        return data.access_token;
    }

    async function getAccessToken() {
        let token = sessionStorage.getItem(TOKEN_KEY);
        const expiry = Number(sessionStorage.getItem(EXPIRY_KEY) || 0);
        if (token && Date.now() < expiry - 60000) return token;
        if (localStorage.getItem(REFRESH_KEY)) return await refreshAccessToken();
        return token;
    }

    async function loadRecentlyPlayed() {
        try {
            setMessage("Chargement…");
            let token = await getAccessToken();
            if (!token) {
                setMessage("Non connecté");
                return;
            }

            let response = await fetch("https://api.spotify.com/v1/me/player/recently-played?limit=1", {
                headers: { Authorization: "Bearer " + token }
            });

            if (response.status === 401) {
                token = await refreshAccessToken();
                if (token) {
                    response = await fetch("https://api.spotify.com/v1/me/player/recently-played?limit=1", {
                        headers: { Authorization: "Bearer " + token }
                    });
                }
            }

            if (!response || !response.ok) {
                if (response?.status === 403) throw new Error("Spotify refuse l'accès à l'historique. Vérifie les réglages de ton application.");
                throw new Error("Impossible de récupérer l'historique Spotify.");
            }

            const data = await response.json();
            showTrack(data.items?.[0]);
            setMessage("Connecté à Spotify");
            refreshButton.hidden = false;
            connectButton.textContent = "Reconnecter Spotify";
            help.textContent = "Dernière écoute récupérée depuis ton historique Spotify.";
        } catch (error) {
            setMessage("Erreur Spotify", true);
            help.textContent = error.message || "Une erreur est survenue.";
        }
    }

    async function connectSpotify() {
        if (SPOTIFY_CLIENT_ID === "TON_CLIENT_ID_SPOTIFY") {
            help.textContent = "Ajoute d'abord ton Client ID Spotify dans script.js (variable SPOTIFY_CLIENT_ID).";
            return;
        }
        if (!window.isSecureContext) {
            help.textContent = "La connexion Spotify nécessite HTTPS (ou localhost).";
            return;
        }

        const verifier = randomString(64);
        const challenge = await createChallenge(verifier);
        sessionStorage.setItem("spotify_pkce_verifier", verifier);
        const params = new URLSearchParams({
            client_id: SPOTIFY_CLIENT_ID,
            response_type: "code",
            redirect_uri: REDIRECT_URI,
            code_challenge_method: "S256",
            code_challenge: challenge,
            scope: SCOPES
        });
        window.location.href = "https://accounts.spotify.com/authorize?" + params.toString();
    }

    async function handleSpotifyCallback() {
        const params = new URLSearchParams(window.location.search);
        const code = params.get("code");
        const error = params.get("error");
        if (error) {
            help.textContent = "Connexion Spotify annulée : " + error;
            window.history.replaceState({}, document.title, REDIRECT_URI);
            return;
        }
        if (!code) return;

        const verifier = sessionStorage.getItem("spotify_pkce_verifier");
        if (!verifier) {
            help.textContent = "Session de connexion manquante. Clique sur Connecter Spotify.";
            return;
        }

        try {
            setMessage("Finalisation de la connexion…");
            const response = await fetch("https://accounts.spotify.com/api/token", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({
                    client_id: SPOTIFY_CLIENT_ID,
                    grant_type: "authorization_code",
                    code,
                    redirect_uri: REDIRECT_URI,
                    code_verifier: verifier
                })
            });
            if (!response.ok) throw new Error("Spotify n'a pas validé la connexion.");
            await saveTokenResponse(await response.json());
            sessionStorage.removeItem("spotify_pkce_verifier");
            window.history.replaceState({}, document.title, REDIRECT_URI);
            await loadRecentlyPlayed();
        } catch (error) {
            setMessage("Connexion impossible", true);
            help.textContent = error.message;
        }
    }

    connectButton.addEventListener("click", connectSpotify);
    refreshButton.addEventListener("click", loadRecentlyPlayed);
    handleSpotifyCallback();

    if (sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(REFRESH_KEY)) {
        loadRecentlyPlayed();
    }
})();
