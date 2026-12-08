import { buildDetailCard } from './cardKit';
import type { ProblemEmbedData } from './problemData';

/** 1200x630 の問題用OGPカードSVG */
export function buildProblemCardSVG(problem: ProblemEmbedData, options: { siteName: string }): string {
    const acRateText = problem.acRate !== null ? `${problem.acRate.toFixed(1)}%` : '-';
    // AC率に応じて色付け (高い=緑、低い=赤っぽく)。データなしはモノクロ
    let bigColor = '#111111';
    if (problem.acRate !== null) {
        if (problem.acRate >= 70) bigColor = '#008000';
        else if (problem.acRate >= 40) bigColor = '#b06000';
        else bigColor = '#c02020';
    }

    return buildDetailCard({
        headerTitle: problem.taskId,
        headerSubtitle: problem.contestTitle,
        bigLabel: 'ACCEPTANCE',
        bigText: acRateText,
        bigColor,
        accentColor: bigColor,
        metaLines: [
            `AC: ${problem.acCount.toLocaleString('en-US')}`,
            `Submissions: ${problem.submissionCount.toLocaleString('en-US')}`,
        ],
        rows: [
            { label: 'CONTEST', value: problem.contestTitle },
            { label: 'SUBMISSIONS', value: problem.submissionCount.toLocaleString('en-US') },
            { label: 'AC COUNT', value: problem.acCount.toLocaleString('en-US') },
            { label: 'AC RATE', value: acRateText },
            { label: 'AC USERS', value: problem.acUserCount.toLocaleString('en-US') },
            { label: 'FASTEST AC', value: problem.fastestAcTime !== null ? `${problem.fastestAcTime} ms` : '-' },
            { label: 'SHORTEST AC', value: problem.shortestAcLength !== null ? `${problem.shortestAcLength} B` : '-' },
        ],
        siteName: options.siteName,
    });
}
