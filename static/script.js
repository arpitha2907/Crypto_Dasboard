
        // Global state
        let bitcoinChart = null;
        let currentDays = 7;
        let marketData = [];

        // Utility: Show error banner
        function showError(message) {
            const banner = document.getElementById('connection-error-banner');
            document.getElementById('error-message').textContent = message;
            banner.classList.remove('hidden');
            setTimeout(() => banner.classList.add('hidden'), 5000);
        }

        // Initialize dashboard
        async function init() {
            console.log('🚀 Initializing CryptoPulse (Python Backend)...');
            try {
                await loadMarketData();
                await loadDeFiYields();
                await loadOnChainAnalytics();
                await loadBitcoinChart(currentDays);
                await loadArbitrageData();
                setupEventListeners();
                
                // Refresh interval
                setInterval(async () => {
                    await loadMarketData();
                    await loadArbitrageData();
                }, 60000);
                
            } catch (error) {
                console.error('❌ Initialization error:', error);
                showError('Failed to initialize dashboard');
            }
        }

        // 1. Load Market Data (Calls Python /api/market)
        async function loadMarketData() {
            try {
                const response = await fetch('/api/market');
                if (!response.ok) throw new Error('Backend Error');
                marketData = await response.json();
                
                updatePortfolio(marketData);
                updateHeatmap(marketData);
                updateMarketTable(marketData);
            } catch (error) {
                console.error(error);
                showError('Failed to load market data.');
            }
        }

        // 2. Load DeFi Yields (Calls Python /api/defi-yields)
        async function loadDeFiYields() {
            try {
                const response = await fetch('/api/defi-yields');
                const topPools = await response.json();
                
                const container = document.getElementById('defi-content');
                container.innerHTML = '';
                
                if (topPools.length > 0) {
                    topPools.forEach(pool => {
                        const div = document.createElement('div');
                        div.className = 'flex justify-between items-center bg-gray-700/50 p-3 rounded-lg hover:bg-gray-700 transition cursor-pointer';
                        const apyColor = pool.apy > 10 ? 'text-green-400' : 'text-blue-400';
                        div.innerHTML = `
                            <div class="flex-1">
                                <div class="font-semibold text-sm">${pool.symbol || 'Unknown'}</div>
                                <div class="text-xs text-gray-400">${pool.project} · ${pool.chain}</div>
                            </div>
                            <div class="text-right">
                                <div class="${apyColor} font-bold text-lg">${pool.apy.toFixed(2)}%</div>
                                <div class="text-xs text-gray-400">TVL: ${(pool.tvlUsd / 1e6).toFixed(1)}M</div>
                            </div>
                        `;
                        container.appendChild(div);
                    });
                }
                document.getElementById('defi-loader').classList.add('hidden');
                container.classList.remove('hidden');
            } catch (e) { console.error(e); }
        }

        // 3. Load On-Chain (Calls Python /api/onchain)
        async function loadOnChainAnalytics() {
            try {
                const response = await fetch('/api/onchain');
                const data = await response.json();
                
                document.getElementById('active-protocols').textContent = data.active_protocols;
                document.getElementById('defi-tvl').textContent = `$${(data.total_tvl / 1e9).toFixed(2)}B`;
                
                const changeElem = document.getElementById('tvl-change');
                changeElem.textContent = `${data.tvl_change > 0 ? '+' : ''}${data.tvl_change.toFixed(2)}%`;
                changeElem.className = `font-bold ${data.tvl_change > 0 ? 'text-green-400' : 'text-red-400'}`;
                
                document.getElementById('onchain-loader').classList.add('hidden');
                document.getElementById('onchain-content').classList.remove('hidden');
            } catch (e) { console.error(e); }
        }

        // 4. Bitcoin Chart (Calls Python /api/bitcoin-chart)
        async function loadBitcoinChart(days) {
            try {
                document.getElementById('chart-loader').classList.remove('hidden');
                const response = await fetch(`/api/bitcoin-chart?days=${days}`);
                const data = await response.json();
                
                const ctx = document.getElementById('bitcoinChart').getContext('2d');
                if (bitcoinChart) bitcoinChart.destroy();
                
                const labels = data.prices.map(p => {
                    const date = new Date(p[0]);
                    return days === 1 ? date.toLocaleTimeString() : date.toLocaleDateString();
                });
                
                bitcoinChart = new Chart(ctx, {
                    type: 'line',
                    data: {
                        labels: labels,
                        datasets: [{
                            label: 'BTC Price',
                            data: data.prices.map(p => p[1]),
                            borderColor: '#6366f1',
                            backgroundColor: 'rgba(99, 102, 241, 0.1)',
                            fill: true,
                            tension: 0.4,
                            pointRadius: 0
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: {
                            y: { grid: { color: '#374151' }, ticks: { color: '#9ca3af' } },
                            x: { display: false }
                        },
                        interaction: { intersect: false, mode: 'index' }
                    }
                });
                document.getElementById('chart-loader').classList.add('hidden');
            } catch (e) { console.error(e); }
        }

        // 5. Arbitrage (Calls Python /api/arbitrage - Includes Kraken)
        async function loadArbitrageData() {
            try {
                const response = await fetch('/api/arbitrage');
                const opportunities = await response.json();
                
                const container = document.getElementById('arbitrage-content');
                container.innerHTML = '';
                
                if (opportunities.length > 0) {
                    opportunities.forEach(opp => {
                        const div = document.createElement('div');
                        div.className = 'flex justify-between items-center bg-gray-800 p-2 rounded border border-green-900/50';
                        div.innerHTML = `
                            <div>
                                <div class="text-sm font-bold text-white">${opp.asset} Arbitrage</div>
                                <div class="text-xs text-gray-400">Buy ${opp.buy} ($${opp.price_buy.toFixed(2)})</div>
                                <div class="text-xs text-gray-400">Sell ${opp.sell} ($${opp.price_sell.toFixed(2)})</div>
                            </div>
                            <div class="text-green-400 font-bold text-lg">+${opp.profit.toFixed(2)}%</div>
                        `;
                        container.appendChild(div);
                    });
                } else {
                    container.innerHTML = '<p class="text-gray-500 text-sm text-center">No significant spreads found (Checking Binance, Kraken, Gecko).</p>';
                }
                
                document.getElementById('arbitrage-loader').classList.add('hidden');
                container.classList.remove('hidden');
            } catch (e) { console.error(e); }
        }

        // 6. UI Helpers (Portfolio, Heatmap, Tables)
        function updatePortfolio(data) {
            const btc = data.find(c => c.id === 'bitcoin');
            const eth = data.find(c => c.id === 'ethereum');
            if (btc && eth) {
                const totalValue = (btc.current_price * 0.5) + (eth.current_price * 2);
                const avgChange = ((btc.price_change_percentage_24h + eth.price_change_percentage_24h) / 2);
                document.getElementById('portfolio-value').textContent = `$${totalValue.toLocaleString(undefined, {maximumFractionDigits:2})}`;
                const pChange = document.getElementById('portfolio-change');
                pChange.textContent = `${avgChange > 0 ? '+' : ''}${avgChange.toFixed(2)}%`;
                pChange.className = avgChange > 0 ? 'text-green-400' : 'text-red-400';
                document.getElementById('portfolio-loading').classList.add('hidden');
                document.getElementById('portfolio-content').classList.remove('hidden');
            }
        }

        function updateHeatmap(data) {
            const container = document.getElementById('heatmap');
            container.innerHTML = '';
            data.slice(0, 10).forEach(coin => {
                const change = coin.price_change_percentage_24h || 0;
                const color = change > 5 ? 'bg-green-600' : change > 0 ? 'bg-green-500' : change > -5 ? 'bg-red-500' : 'bg-red-600';
                const div = document.createElement('div');
                div.className = `heatmap-item ${color} p-4 rounded-lg text-center cursor-pointer`;
                div.innerHTML = `<div class="font-bold text-sm">${coin.symbol.toUpperCase()}</div><div class="text-xs mt-1">${change.toFixed(1)}%</div>`;
                container.appendChild(div);
            });
            const topMover = data.reduce((max, coin) => Math.abs(coin.price_change_percentage_24h) > Math.abs(max.price_change_percentage_24h) ? coin : max);
            document.getElementById('whale-alert').textContent = `${topMover.symbol.toUpperCase()} ${topMover.price_change_percentage_24h > 0 ? '📈' : '📉'} ${topMover.price_change_percentage_24h.toFixed(1)}%`;
        }

        function updateMarketTable(data) {
            const tbody = document.getElementById('market-table-body');
            tbody.innerHTML = '';
            data.slice(0, 10).forEach(coin => {
                const tr = document.createElement('tr');
                tr.className = 'border-b border-gray-800 hover:bg-gray-800 transition';
                tr.innerHTML = `
                    <td class="p-2 flex items-center space-x-2"><img src="${coin.image}" class="w-6 h-6"><span>${coin.name}</span></td>
                    <td class="p-2 font-mono">$${coin.current_price.toLocaleString()}</td>
                    <td class="p-2 font-bold ${coin.price_change_percentage_24h > 0 ? 'text-green-400' : 'text-red-400'}">${coin.price_change_percentage_24h.toFixed(2)}%</td>
                    <td class="p-2 hidden sm:table-cell">$${(coin.market_cap / 1e9).toFixed(2)}B</td>
                    <td class="p-2 ${Math.abs(coin.price_change_percentage_24h) > 5 ? 'text-yellow-400' : 'text-green-400'}">${Math.abs(coin.price_change_percentage_24h) > 5 ? 'Med' : 'Low'}</td>
                `;
                tbody.appendChild(tr);
            });
        }

        // Event Listeners
        function setupEventListeners() {
            // Chart Time Buttons
            document.querySelectorAll('.time-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    document.querySelectorAll('.time-btn').forEach(b => {
                        b.classList.remove('active', 'bg-indigo-600');
                        b.classList.add('bg-gray-700');
                    });
                    e.target.classList.add('active', 'bg-indigo-600');
                    e.target.classList.remove('bg-gray-700');
                    currentDays = e.target.dataset.days;
                    loadBitcoinChart(currentDays);
                });
            });

            // Chat Interface
            const chatModal = document.getElementById('chat-modal');
            document.getElementById('chat-toggle').addEventListener('click', () => chatModal.classList.remove('hidden'));
            document.getElementById('chat-close').addEventListener('click', () => chatModal.classList.add('hidden'));

            // Chat Send
            document.getElementById('chat-send').addEventListener('click', async () => {
                const input = document.getElementById('chat-input');
                const text = input.value;
                if (!text) return;

                const msgContainer = document.getElementById('chat-messages');
                msgContainer.innerHTML += `<div class="p-3 bg-gray-700 rounded-lg self-end max-w-xs text-sm mb-2">${text}</div>`;
                input.value = '';

                // Call Python Backend Proxy
                try {
                    const res = await fetch('/api/chat', {
                        method: 'POST',
                        headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({message: text})
                    });
                    const data = await res.json();
                    const reply = data.choices ? data.choices[0].message.content : "AI Error";
                    msgContainer.innerHTML += `<div class="p-3 bg-indigo-600 rounded-lg self-start max-w-xs text-sm mb-2">${reply}</div>`;
                    msgContainer.scrollTop = msgContainer.scrollHeight;
                } catch (e) {
                    msgContainer.innerHTML += `<div class="p-3 bg-red-600 rounded-lg self-start max-w-xs text-sm mb-2">Error connecting to AI</div>`;
                }
            });

            // AI Insights Button
            document.getElementById('generate-ai-btn').addEventListener('click', async () => {
                const loader = document.getElementById('ai-prediction-loader');
                const text = document.getElementById('ai-prediction-text');
                
                loader.classList.remove('hidden');
                text.classList.add('hidden');
                
                // Using the chat proxy for general insights
                try {
                    const res = await fetch('/api/chat', {
                        method: 'POST',
                        headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({message: "Give me a very short market summary for Bitcoin and Ethereum based on current trends."})
                    });
                    const data = await res.json();
                    text.textContent = data.choices ? data.choices[0].message.content : "Could not generate insight.";
                } catch (e) {
                    text.textContent = "AI Service Unavailable.";
                }
                loader.classList.add('hidden');
                text.classList.remove('hidden');
            });
        }

        // Start
        init();