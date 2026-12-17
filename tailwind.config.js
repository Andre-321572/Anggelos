/** @type {import('tailwindcss').Config} */
export default {
    content: [
        './resources/views/**/*.blade.php',
        './resources/js/**/*.js',
    ],
    theme: {
        extend: {
            colors: {
                anggelos: {
                    blue: '#0052cc',
                    sky: '#00a3ff',
                    darkBlue: '#003399',
                    ink: '#0b1b3f',
                    green: '#10b981',
                    bg: '#f8fafc',
                },
            },
            fontFamily: {
                sans: ['Inter', 'sans-serif'],
            },
        },
    },
    plugins: [],
};
