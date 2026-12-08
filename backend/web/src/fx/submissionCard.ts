import { buildDetailCard } from './cardKit';
import { formatSubmissionDateTime } from './embedHtml';
import { getStatusColor, type SubmissionEmbedData } from './submissionData';

interface SubmissionCardOptions {
    siteName: string;
}

/** 1200x630 の提出用OGPカードSVGを組み立てる */
export function buildSubmissionCardSVG(sub: SubmissionEmbedData, options: SubmissionCardOptions): string {
    const statusColor = getStatusColor(sub.status);
    const timeText = sub.time >= 0 ? `${sub.time} ms` : '-';
    const memoryText = sub.memory >= 0 ? `${sub.memory} KB` : '-';

    return buildDetailCard({
        headerTitle: sub.userName,
        headerSubtitle: 'AtCoder Submission',
        bigLabel: 'JUDGE RESULT',
        bigText: sub.status,
        bigColor: statusColor,
        accentColor: statusColor,
        metaLines: [`No. ${sub.submissionId}`, formatSubmissionDateTime(sub.datetime), `Score: ${sub.score}`],
        rows: [
            { label: 'PROBLEM', value: sub.taskId },
            { label: 'CONTEST', value: sub.contestTitle },
            { label: 'LANGUAGE', value: sub.language },
            { label: 'SCORE', value: sub.score.toString() },
            { label: 'TIME', value: timeText },
            { label: 'MEMORY', value: memoryText },
            { label: 'CODE LENGTH', value: `${sub.codeLength} B` },
        ],
        siteName: options.siteName,
    });
}
