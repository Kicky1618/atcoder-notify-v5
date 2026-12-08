import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import '../default';

gsap.registerPlugin(SplitText);
gsap.registerPlugin(ScrollTrigger);

interface FeatureExplain {
    title: string;
    subtitle?: string;
    description: string;
}

const featureExplains: Record<string, FeatureExplain> = {
    remind: {
        title: 'Contest Reminder',
        subtitle: 'Never miss an AtCoder contest again.',
        description:
            'We send <strong>timely reminders</strong> before each contest starts—complete with customizable countdowns and <strong>timezone-aware</strong> notifications.',
    },
    notify: {
        title: 'Submission Realtime Notify',
        subtitle: 'Know your results the instant they arrive.',
        description: 'Receive <strong>instant alerts</strong> for every submission (AC, WA, TLE, etc.), so you’ll always be on top of your performance.',
    },
    web_dash: {
        title: 'Web Dashboard',
        subtitle: 'All your stats in one sleek interface.',
        description: 'Browse your contest history, track <strong>rating changes over time</strong>, and visualize your progress with intuitive charts.',
    },
    custom: {
        title: 'Customization',
        subtitle: 'Notifications your way.',
        description: 'Fine-tune where and when you get alerts—Discord, Slack, or email—with <strong>flexible filters</strong> and scheduling options.',
    },
};

window.addEventListener('load', () => {
    const featureItems = Array.from(document.querySelectorAll<HTMLElement>('#scene2 #feature-list li'));
    const featureTitle = document.getElementById('feature-title');
    const featureDescription = document.getElementById('feature-description');
    if (!featureTitle || !featureDescription || featureItems.length === 0) {
        return;
    }

    const activateFeature = (item: HTMLElement) => {
        const featureId = item.dataset.item || '';
        const feature = featureExplains[featureId];
        if (!feature) {
            return;
        }

        featureItems.forEach((featureItem) => {
            featureItem.classList.toggle('active', featureItem === item);
            featureItem.setAttribute('aria-pressed', String(featureItem === item));
        });

        featureTitle.innerHTML = feature.title;
        featureDescription.innerHTML = feature.description;
        gsap.fromTo(
            [featureTitle, featureDescription],
            { opacity: 0, y: 8 },
            { opacity: 1, y: 0, duration: 0.28, stagger: 0.05, ease: 'power2.out', overwrite: true },
        );
    };

    featureItems.forEach((item) => {
        const arrow = document.createElement('span');
        arrow.className = 'feature-arrow';
        arrow.textContent = '→';
        item.appendChild(arrow);
        item.setAttribute('role', 'button');
        item.setAttribute('aria-pressed', 'false');
        item.addEventListener('click', () => activateFeature(item));
        item.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                activateFeature(item);
            }
        });
    });
    activateFeature(featureItems[0]);

    const split = SplitText.create('#scene2 h2', { type: 'words,chars' });
    gsap.timeline({
        scrollTrigger: {
            trigger: '#scene2 h2',
            start: 'top 82%',
        },
    })
        .from(split.chars, {
            duration: 0.36,
            y: 24,
            opacity: 0,
            stagger: 0.008,
            ease: 'power3.out',
        })
        .from(
            '#scene2 .section-description',
            {
                duration: 0.3,
                y: 12,
                opacity: 0,
                ease: 'power2.out',
            },
            '-=0.2',
        )
        .from(
            '#feature-list li',
            {
                duration: 0.3,
                y: 14,
                opacity: 0,
                stagger: 0.035,
                ease: 'power2.out',
            },
            '-=0.15',
        )
        .from(
            '#feature-view',
            {
                duration: 0.34,
                y: 18,
                opacity: 0,
                ease: 'power2.out',
            },
            '-=0.25',
        );
});
