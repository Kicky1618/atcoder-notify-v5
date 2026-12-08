import { buildDetailCard } from './cardKit';
import { formatSubmissionDateTime } from './embedHtml';
import { getContestTypeColor, type ContestEmbedData } from './contestData';

function formatDuration(minutes: number): string {
    if (minutes % 60 === 0) return `${minutes / 60}h`;
    if (minutes > 60) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
    return `${minutes}m`;
}

/** 1200x630 のコンテスト用OGPカードSVG */
export function buildContestCardSVG(contest: ContestEmbedData, options: { siteName: string }): string {
    const color = getContestTypeColor(contest);
    const ratedRange = contest.ratingRangeEnd >= 9999 ? `${contest.ratingRangeBegin} ~` : `${contest.ratingRangeBegin} ~ ${contest.ratingRangeEnd}`;

    return buildDetailCard({
        headerTitle: contest.contestId,
        headerSubtitle: contest.title,
        bigLabel: 'CONTEST TYPE',
        bigText: contest.typeLabel,
        bigColor: color,
        accentColor: color,
        metaLines: [formatSubmissionDateTime(contest.startTime), `Duration: ${formatDuration(contest.duration)}`],
        rows: [
            { label: 'START', value: formatSubmissionDateTime(contest.startTime) },
            { label: 'DURATION', value: formatDuration(contest.duration) },
            { label: 'RATED RANGE', value: ratedRange },
            { label: 'RATED USERS', value: contest.ratedUsers > 0 ? contest.ratedUsers.toLocaleString('en-US') : '-' },
            { label: 'SUBMISSIONS', value: contest.submissionCount > 0 ? contest.submissionCount.toLocaleString('en-US') : '-' },
            { label: 'AC COUNT', value: contest.acCount > 0 ? contest.acCount.toLocaleString('en-US') : '-' },
            { label: 'WINNER', value: contest.winnerName || '-' },
        ],
        siteName: options.siteName,
    });
}
