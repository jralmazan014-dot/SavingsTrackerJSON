const API_BASE = 'https://jsonplaceholder.typicode.com';

const ACCOUNT_TYPES = { bank: 'Bank', digital: 'Digital Bank', cash: 'Cash' };
const ACCOUNT_ICONS = { bank: 'bank', digital: 'card', cash: 'cash' };
const CATEGORIES = { income: 'Income', expense: 'Expense', investment: 'Investment',
                     savings: 'Savings', emergency: 'Emergency fund' };
const CHART_COLORS = { income: '#1fa463', expense: '#e5484d', investment: '#3b82f6',
                       savings: '#f5a524', emergency: '#8b5cf6' };
const TIERS = [[1000000, '1M'], [5000000, '5M'], [10000000, '10M']];
const CURRENCIES = { PHP: ['₱', 'Philippine peso (₱)'], USD: ['$', 'US dollar ($)'],
                     EUR: ['€', 'Euro (€)'], JPY: ['¥', 'Japanese yen (¥)'] };
// key: [label, days back, chart bucket size]
const PERIODS = {
  week: ['1 Week', 7, 'day'], '2weeks': ['2 Weeks', 14, 'day'], month: ['1 Month', 30, 'day'],
  quarter: ['Quarterly', 91, 'week'], '6months': ['Semi-annually', 182, 'month'],
  year: ['Annual', 365, 'month'], '3years': ['3 Years', 1095, 'month'],
  '5years': ['5 Years', 1826, 'quarter'], '10years': ['10 Years', 3652, 'year']
};
const HIST_PERIODS = ['all', 'week', '2weeks', 'month', 'quarter', '6months', 'year', '3years', '5years', '10years'];
