import '../../default';
import '../../styles/tool.scss';
import { calculateAlgorithmRating } from '../rating_simulator/ratingMath';

type ContestSeries = 'ABC' | 'ARC' | 'AGC';

interface UserDetail {
    name: string;
    algoRating: number | null;
}

interface RatingHistoryEvent {
    isHeuristic: boolean;
    isRated: boolean;
    InnerPerformance: number;
    performance: number;
    place: number;
    contest: {
        id: string;
        title: string;
        contestType: string;
        startTime: string;
        endTime: string;
    };
}

const SERIES: ContestSeries[] = ['ABC', 'ARC', 'AGC'];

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
    const usernameInput = requiredElement<HTMLInputElement>('altcoder-username');
    const statusMessage = requiredElement<HTMLParagraphElement>('status-message');
    const tableBody = requiredElement<HTMLTableSectionElement>('series-table-body');
    const seriesButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-series]'));

    let selectedSeries: ContestSeries = 'ABC';
    let history: RatingHistoryEvent[] = [];
    let updateTimer: ReturnType<typeof setTimeout> | null = null;
    let requestSequence = 0;

    const setStatus = (message: string, isError = false) => {
        statusMessage.textContent = message;
        statusMessage.classList.toggle('error', isError);
    };

    const formatRating = (rating: number) => {
        if (!Number.isFinite(rating) || rating <= 0) {
            return '-';
        }
        return String(Math.round(rating));
    };

    const filterSeries = (series: ContestSeries) => {
        return history
            .filter((event) => !event.isHeuristic && event.isRated && event.contest.contestType === series)
            .sort((a, b) => b.contest.endTime.localeCompare(a.contest.endTime));
    };

    const renderTable = () => {
        const events = filterSeries(selectedSeries);
        tableBody.innerHTML = '';
        if (events.length === 0) {
            const row = document.createElement('tr');
            const cell = document.createElement('td');
            cell.colSpan = 5;
            cell.className = 'muted';
            cell.textContent = `No rated ${selectedSeries} contests found.`;
            row.appendChild(cell);
            tableBody.appendChild(row);
            return;
        }

        events.forEach((event) => {
            const row = document.createElement('tr');
            const contest = document.createElement('td');
            contest.textContent = event.contest.title || event.contest.id;
            const date = document.createElement('td');
            date.textContent = event.contest.endTime.slice(0, 10);
            date.className = 'muted';
            const place = document.createElement('td');
            place.textContent = String(event.place);
            place.className = 'numeric';
            const performance = document.createElement('td');
            performance.textContent = String(Math.round(event.performance));
            performance.className = 'numeric';
            const innerPerformance = document.createElement('td');
            innerPerformance.textContent = String(Math.round(event.InnerPerformance));
            innerPerformance.className = 'numeric';
            row.append(contest, date, place, performance, innerPerformance);
            tableBody.appendChild(row);
        });
    };

    const renderSummary = () => {
        SERIES.forEach((series) => {
            const events = filterSeries(series);
            const rating = calculateAlgorithmRating(events);
            requiredElement<HTMLElement>(`${series.toLowerCase()}-rating`).textContent = formatRating(rating);
            requiredElement<HTMLElement>(`${series.toLowerCase()}-count`).textContent = `${events.length} contest${events.length === 1 ? '' : 's'}`;
        });
        renderTable();
    };

    const update = async () => {
        const sequence = ++requestSequence;
        const username = usernameInput.value.trim();
        if (!username) {
            history = [];
            renderSummary();
            setStatus('Enter a username to calculate alternate ratings.');
            return;
        }

        setStatus('Loading contest history…');
        try {
            const encodedUsername = encodeURIComponent(username);
            const [user, userHistory] = await Promise.all([
                fetchJson<UserDetail>(`/api/v1/users/detail/${encodedUsername}`),
                fetchJson<RatingHistoryEvent[]>(`/api/v1/users/detail/${encodedUsername}/history`),
            ]);
            if (sequence !== requestSequence) {
                return;
            }
            history = Array.isArray(userHistory) ? userHistory : [];
            renderSummary();
            const ratingText = user.algoRating ? ` Overall algorithm rating: ${Math.round(user.algoRating)}.` : '';
            setStatus(`Showing alternate ratings for ${user.name}.${ratingText}`);
        } catch (error) {
            if (sequence !== requestSequence) {
                return;
            }
            history = [];
            renderSummary();
            setStatus(error instanceof Error ? error.message : 'Failed to load contest history.', true);
        }
    };

    const scheduleUpdate = () => {
        if (updateTimer) {
            clearTimeout(updateTimer);
        }
        updateTimer = setTimeout(update, 250);
    };

    seriesButtons.forEach((button) => {
        button.addEventListener('click', () => {
            selectedSeries = (button.dataset.series || 'ABC') as ContestSeries;
            seriesButtons.forEach((seriesButton) => {
                const isActive = seriesButton === button;
                seriesButton.classList.toggle('active', isActive);
                seriesButton.setAttribute('aria-selected', String(isActive));
            });
            renderTable();
        });
    });
    usernameInput.addEventListener('input', scheduleUpdate);
});
