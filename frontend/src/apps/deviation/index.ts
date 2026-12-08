import '../../default';
import '../../styles/tool.scss';
import { mapRatingInv } from '../rating_simulator/ratingMath';

interface DeviationAPI {
    algoRatingAvg: number;
    algoRatingStdDev: number;
    algoRawRatingAvg: number;
    algoRawRatingStdDev: number;
    heuristicRatingAvg: number;
    heuristicRatingStdDev: number;
    heuristicRawRatingAvg: number;
    heuristicRawRatingStdDev: number;
}

interface UserDetail {
    algoRating: number | null;
    heuristicRating: number | null;
}

type InputMode = 'username' | 'rating';

function requiredElement<T extends HTMLElement>(id: string): T {
    const element = document.getElementById(id);
    if (!element) {
        throw new Error(`Missing element: ${id}`);
    }
    return element as T;
}

async function fetchJson<T>(url: string): Promise<T> {
    const response = await fetch(url);
    const text = await response.text();
    let data: any;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error('The API returned an invalid response.');
    }
    if (!response.ok) {
        throw new Error(data?.error || `Request failed with status ${response.status}.`);
    }
    return data as T;
}

window.addEventListener('load', () => {
    const usernameInput = requiredElement<HTMLInputElement>('deviation-username');
    const ratingInput = requiredElement<HTMLInputElement>('deviation-rating');
    const usernameInputGroup = requiredElement<HTMLLabelElement>('username-input-group');
    const ratingInputGroup = requiredElement<HTMLLabelElement>('rating-input-group');
    const tableBody = requiredElement<HTMLTableSectionElement>('deviation-table-body');
    const statusMessage = requiredElement<HTMLParagraphElement>('status-message');
    const modeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mode]'));

    let mode: InputMode = 'username';
    let statsPromise: Promise<DeviationAPI> | null = null;
    let updateTimer: ReturnType<typeof setTimeout> | null = null;
    let requestSequence = 0;

    const getStats = () => {
        if (!statsPromise) {
            statsPromise = fetchJson<DeviationAPI>('/api/v1/users/deviation');
        }
        return statsPromise;
    };

    const setStatus = (message: string, isError = false) => {
        statusMessage.textContent = message;
        statusMessage.classList.toggle('error', isError);
    };

    const formatNumber = (value: number, digits = 2) => {
        if (!Number.isFinite(value)) {
            return '-';
        }
        return value.toFixed(digits);
    };

    const appendRow = (type: string, rating: number, tScore: number, average: number, standardDeviation: number) => {
        const row = document.createElement('tr');
        const values = [type, formatNumber(rating, 0), formatNumber(tScore), formatNumber(average), formatNumber(standardDeviation)];
        values.forEach((value, index) => {
            const cell = document.createElement('td');
            cell.textContent = value;
            if (index > 0) {
                cell.classList.add('numeric');
            }
            row.appendChild(cell);
        });
        tableBody.appendChild(row);
    };

    const renderRows = (stats: DeviationAPI, algoRating: number, heuristicRating: number) => {
        tableBody.innerHTML = '';
        const algoRawRating = mapRatingInv(algoRating);
        const heuristicRawRating = mapRatingInv(heuristicRating);
        appendRow(
            'Algorithm',
            algoRating,
            ((algoRating - stats.algoRatingAvg) / stats.algoRatingStdDev) * 10 + 50,
            stats.algoRatingAvg,
            stats.algoRatingStdDev,
        );
        appendRow(
            'Algorithm (Inner)',
            algoRawRating,
            ((algoRawRating - stats.algoRawRatingAvg) / stats.algoRawRatingStdDev) * 10 + 50,
            stats.algoRawRatingAvg,
            stats.algoRawRatingStdDev,
        );
        appendRow(
            'Heuristic',
            heuristicRating,
            ((heuristicRating - stats.heuristicRatingAvg) / stats.heuristicRatingStdDev) * 10 + 50,
            stats.heuristicRatingAvg,
            stats.heuristicRatingStdDev,
        );
        appendRow(
            'Heuristic (Inner)',
            heuristicRawRating,
            ((heuristicRawRating - stats.heuristicRawRatingAvg) / stats.heuristicRawRatingStdDev) * 10 + 50,
            stats.heuristicRawRatingAvg,
            stats.heuristicRawRatingStdDev,
        );
    };

    const renderEmpty = (message: string) => {
        tableBody.innerHTML = '';
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 5;
        cell.className = 'muted';
        cell.textContent = message;
        row.appendChild(cell);
        tableBody.appendChild(row);
    };

    const update = async () => {
        const sequence = ++requestSequence;
        if (mode === 'username' && usernameInput.value.trim() === '') {
            renderEmpty('Enter a username to calculate deviation scores.');
            setStatus('Enter a username or switch to rating input.');
            return;
        }

        setStatus('Loading deviation statistics…');
        try {
            const stats = await getStats();
            let algoRating = 0;
            let heuristicRating = 0;
            if (mode === 'username') {
                const username = usernameInput.value.trim();
                const user = await fetchJson<UserDetail>(`/api/v1/users/detail/${encodeURIComponent(username)}`);
                algoRating = user.algoRating || 0;
                heuristicRating = user.heuristicRating || 0;
            } else {
                algoRating = Number(ratingInput.value) || 0;
                heuristicRating = algoRating;
            }
            if (sequence !== requestSequence) {
                return;
            }
            renderRows(stats, algoRating, heuristicRating);
            setStatus(mode === 'username' ? `Showing deviation scores for ${usernameInput.value.trim()}.` : 'Showing deviation scores for the entered rating.');
        } catch (error) {
            if (sequence !== requestSequence) {
                return;
            }
            renderEmpty('Deviation scores could not be loaded.');
            setStatus(error instanceof Error ? error.message : 'Failed to load deviation scores.', true);
        }
    };

    const scheduleUpdate = () => {
        if (updateTimer) {
            clearTimeout(updateTimer);
        }
        updateTimer = setTimeout(update, 250);
    };

    modeButtons.forEach((button) => {
        button.addEventListener('click', () => {
            mode = (button.dataset.mode || 'username') as InputMode;
            modeButtons.forEach((modeButton) => {
                const isActive = modeButton === button;
                modeButton.classList.toggle('active', isActive);
                modeButton.setAttribute('aria-selected', String(isActive));
            });
            usernameInputGroup.hidden = mode !== 'username';
            ratingInputGroup.hidden = mode !== 'rating';
            update();
        });
    });
    usernameInput.addEventListener('input', scheduleUpdate);
    ratingInput.addEventListener('input', scheduleUpdate);
});
