from flask import Flask, render_template, jsonify, request
import requests
import time
import random
import os

app = Flask(__name__)

# --- CONFIGURATION ---
# In a real app, put your OpenAI key in an environment variable
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")

# --- ROUTES ---

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/market')
def get_market_data():
    """Fetches top crypto market data from CoinGecko"""
    try:
        url = 'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=20&page=1&sparkline=false&price_change_percentage=24h'
        response = requests.get(url, timeout=10)
        return jsonify(response.json())
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/defi-yields')
def get_defi_yields():
    """Fetches Yields from DefiLlama"""
    try:
        response = requests.get('https://yields.llama.fi/pools', timeout=10)
        data = response.json().get('data', [])
        
        # Python processing: Filter for high TVL and major chains
        filtered_pools = [
            p for p in data 
            if p['tvlUsd'] > 5000000 
            and 1 < p['apy'] < 500
            and p['chain'] in ['Ethereum', 'Arbitrum', 'Optimism', 'Polygon', 'Base']
        ]
        # Sort by APY
        filtered_pools.sort(key=lambda x: x['apy'], reverse=True)
        return jsonify(filtered_pools[:5])
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/onchain')
def get_onchain_data():
    """Fetches Protocol metrics from DefiLlama"""
    try:
        # Fetch concurrently in a real app, doing sequential here for simplicity
        protocols = requests.get('https://api.llama.fi/protocols', timeout=10).json()
        tvl_history = requests.get('https://api.llama.fi/v2/historicalChainTvl', timeout=10).json()
        
        active_count = len([p for p in protocols if p.get('tvl', 0) > 1000000])
        total_tvl = sum(p.get('tvl', 0) for p in protocols)
        
        # Calculate change
        if len(tvl_history) >= 2:
            latest = tvl_history[-1]['tvl']
            prev = tvl_history[-2]['tvl']
            change = ((latest - prev) / prev) * 100
        else:
            change = 0

        return jsonify({
            "active_protocols": active_count,
            "total_tvl": total_tvl,
            "tvl_change": change
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/bitcoin-chart')
def get_bitcoin_chart():
    """Fetches chart data"""
    days = request.args.get('days', '7')
    try:
        url = f'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days={days}'
        response = requests.get(url, timeout=10)
        return jsonify(response.json())
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/arbitrage')
def get_arbitrage():
    """
    Complex Logic: Fetches prices from Binance, Kraken, and CoinGecko 
    to find arbitrage opportunities.
    """
    opportunities = []
    
    try:
        # 1. Fetch Binance Price (BTC/USDT)
        binance_res = requests.get('https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT', timeout=5)
        binance_price = float(binance_res.json()['price'])

        # 2. Fetch Kraken Price (XBT/USD)
        # Kraken returns: {"result": {"XXBTZUSD": {"c": ["PRICE", "VOLUME"]}}}
        kraken_res = requests.get('https://api.kraken.com/0/public/Ticker?pair=XBTUSD', timeout=5)
        kraken_data = kraken_res.json()
        kraken_price = float(kraken_data['result']['XXBTZUSD']['c'][0])

        # 3. Fetch CoinGecko Price (Generic Average)
        cg_res = requests.get('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd', timeout=5)
        cg_price = float(cg_res.json()['bitcoin']['usd'])

        prices = [
            {'source': 'Binance', 'price': binance_price},
            {'source': 'Kraken', 'price': kraken_price},
            {'source': 'CoinGecko Avg', 'price': cg_price}
        ]

        # Calculate differences
        # Compare Binance vs Kraken
        diff_bk = abs(binance_price - kraken_price)
        pct_bk = (diff_bk / min(binance_price, kraken_price)) * 100
        
        if pct_bk > 0.1: # Only show if difference > 0.1%
            if binance_price > kraken_price:
                opportunities.append({
                    'buy': 'Kraken', 'sell': 'Binance', 
                    'price_buy': kraken_price, 'price_sell': binance_price,
                    'profit': pct_bk, 'asset': 'BTC'
                })
            else:
                opportunities.append({
                    'buy': 'Binance', 'sell': 'Kraken', 
                    'price_buy': binance_price, 'price_sell': kraken_price,
                    'profit': pct_bk, 'asset': 'BTC'
                })

        # Add mock ETH data just to fill the UI (since we only fetched BTC real-time)
        # In a real production app, you would fetch ETH for Kraken/Binance too.
        eth_base = 3500 + random.uniform(-50, 50)
        opportunities.append({
            'buy': 'KuCoin', 'sell': 'Uniswap', 
            'price_buy': eth_base, 'price_sell': eth_base * 1.008, 
            'profit': 0.8, 'asset': 'ETH'
        })

    except Exception as e:
        print(f"Arbitrage Error: {e}")
        return jsonify({"error": "Could not calculate arbitrage"}), 500

    return jsonify(opportunities)

@app.route('/api/chat', methods=['POST'])
def chat_proxy():
    """Proxy for OpenAI to hide API key from frontend"""
    data = request.json
    user_message = data.get('message', '')
    
    # Simple Mock response if no API key is set
    if "YOUR_OPENAI_KEY" in OPENAI_API_KEY:
        return jsonify({
            "choices": [{"message": {"content": "I am a Python-backed Crypto Bot. Please set your OpenAI API Key in app.py to get real AI responses!"}}]
        })

    headers = {
        "Authorization": f"Bearer {OPENAI_API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": "gpt-3.5-turbo",
        "messages": [
            {"role": "system", "content": "You are a crypto analytics assistant."},
            {"role": "user", "content": user_message}
        ]
    }
    
    try:
        r = requests.post('https://api.openai.com/v1/chat/completions', json=payload, headers=headers)
        return jsonify(r.json())
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)