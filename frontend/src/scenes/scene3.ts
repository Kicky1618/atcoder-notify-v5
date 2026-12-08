import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

window.addEventListener('load', () => {
    const split = SplitText.create('#scene3 h2', { type: 'words,chars' });
    gsap.timeline({
        scrollTrigger: {
            trigger: '#scene3 h2',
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
            '#scene3 .app-container',
            {
                duration: 0.36,
                y: 18,
                opacity: 0,
                stagger: 0.06,
                ease: 'power2.out',
            },
            '-=0.15',
        );
});
