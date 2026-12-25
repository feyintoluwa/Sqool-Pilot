/** @type {import('tailwindcss').Config} */
module.exports = {
    darkMode: ["class"],
    content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
  	extend: {
  		opacity: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [i, String(i / 100)])),
  		fontFamily: {
  			sans: ['"Instrument Sans"', 'sans-serif'],
  			body: ['"Instrument Sans"', 'sans-serif'],
  			label: ['"Instrument Sans"', 'sans-serif'],
  			inter: ['var(--font-inter)'],
  			display: ['"Red Hat Text"', 'sans-serif'],
  			headline: ['"Red Hat Text"', 'sans-serif'],
  			title: ['"Red Hat Text"', 'sans-serif'],
  			mono: ['var(--font-mono)']
  		},
  		borderRadius: {
  			DEFAULT: '0px',
  			sm: '0px',
  			md: '0px',
  			lg: '0px',
  			xl: '0px',
  			'2xl': '0px',
  			'3xl': '0px'
  			},
  		colors: {
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))',
  				deep: 'hsl(var(--primary-deep))',
  				tint: 'hsl(var(--primary-tint))',
  				'tint-strong': 'hsl(var(--primary-tint-strong))'
  			},
  			ink: 'hsl(var(--ink))',
  			band: {
  				DEFAULT: 'hsl(var(--band))',
  				foreground: 'hsl(var(--band-foreground))'
  			},
  			surface: {
  				DEFAULT: 'hsl(var(--surface))',
  				sunken: 'hsl(var(--surface-sunken))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			destructive: {
  					DEFAULT: 'hsl(var(--destructive))',
  					foreground: 'hsl(var(--destructive-foreground))'
  				},
  				success: {
  					DEFAULT: 'hsl(var(--success))',
  					foreground: 'hsl(var(--success-foreground))'
  				},
  				warning: {
  					DEFAULT: 'hsl(var(--warning))',
  					foreground: 'hsl(var(--warning-foreground))'
  				},
  				border: 'hsl(var(--border))',
  				'border-strong': 'hsl(var(--border-strong))',
  				input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			},
  			sidebar: {
  				DEFAULT: 'hsl(var(--sidebar-background))',
  				foreground: 'hsl(var(--sidebar-foreground))',
  				primary: 'hsl(var(--sidebar-primary))',
  				'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
  				accent: 'hsl(var(--sidebar-accent))',
  				'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
  				border: 'hsl(var(--sidebar-border))',
  				ring: 'hsl(var(--sidebar-ring))'
  			}
  		},
  		keyframes: {
  			'accordion-down': {
  				from: {
  					height: '0'
  				},
  				to: {
  					height: 'var(--radix-accordion-content-height)'
  				}
  			},
  			'accordion-up': {
  				from: {
  					height: 'var(--radix-accordion-content-height)'
  				},
  				to: {
  					height: '0'
  				}
  			}
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out'
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],
}