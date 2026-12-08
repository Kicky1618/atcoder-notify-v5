import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import '../default';

window.addEventListener('load', () => {
    const messages = [
        'Never miss a beat in your next AtCoder contest',
        'Realtime submission alerts and contest reminders',
        'Stay ahead with instant contest and rating notifications',
        'Track contests, submissions, and ratings in one place',
        'Your personal AtCoder assistant for contests and stats',
        'Automated reminders and submission feedback',
        'Contest schedules, submission status, and rating changes',
        'Level up your AtCoder workflow with instant updates',
    ];
    const randomIndex = Math.floor(Math.random() * messages.length);
    const randomMessage = messages[randomIndex];
    const messageElement = document.querySelector('span#subtitle') as HTMLSpanElement;
    if (messageElement) {
        messageElement.textContent = randomMessage;
    }

    const split = SplitText.create('h1', { type: 'words,chars' });
    const splitSubtitle = SplitText.create('span#subtitle', { type: 'words' });
    gsap.from('.hero-scene > .eyebrow', {
        duration: 0.45,
        y: 10,
        opacity: 0,
        ease: 'power2.out',
    });
    gsap.from(split.chars, {
        duration: 0.7,
        y: 32,
        opacity: 0,
        stagger: 0.018,
        ease: 'power3.out',
    });
    gsap.from(splitSubtitle.words, {
        duration: 0.55,
        y: 16,
        opacity: 0,
        stagger: 0.045,
        ease: 'power2.out',
        delay: 0.25,
    });
    gsap.from('.hero-actions a', {
        duration: 0.45,
        y: 14,
        opacity: 0,
        stagger: 0.08,
        ease: 'power2.out',
        delay: 0.55,
    });
});
