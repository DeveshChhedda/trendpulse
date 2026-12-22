# Generates sample Google Trends / Google News RSS files for MOCK_FEEDS=true (offline testing).
import os, html, email.utils, time
D = os.path.join(os.path.dirname(__file__), '..', 'fixtures')
now = email.utils.formatdate(time.time())
trends = [
 ("india vs south africa", "500K+", [("India vs South Africa 3rd ODI: playing XI, pitch report and toss update", "Sample Sports Daily"), ("IND vs SA: Captain hints at changes for series decider", "Cricket Wire Demo")]),
 ("gold rate today", "200K+", [("Gold rate today: prices move as rupee weakens against dollar", "Demo Business Times"), ("Gold and silver prices in Mumbai, Delhi, Chennai today", "Money Sample")]),
 ("cbse date sheet 2027", "100K+", [("CBSE date sheet 2027 for Class 10, 12 board exams: where to check", "Edu Sample News"), ("CBSE board exam timetable: key dates students should note", "Exam Desk Demo")]),
 ("smartphone launch", "100K+", [("New flagship smartphone launches in India: price, specs, availability", "Tech Sample"), ("Flagship phone first look: camera and battery upgrades", "Gadget Demo")]),
 ("delhi aqi", "50K+", [("Delhi AQI slips to 'very poor' as winter smog returns", "City Sample Post"), ("GRAP curbs tightened in Delhi-NCR amid pollution spike", "Demo Metro")]),
 ("upcoming ipo", "50K+", [("Upcoming IPOs this week: three mainboard issues open for subscription", "Market Sample"), ("IPO GMP tracker: grey market premium for new listings", "Demo Investor")]),
 ("ott releases this week", "50K+", [("OTT releases this week: new films and series on Netflix, Prime Video", "Showbiz Sample"), ("Weekend watchlist: what's streaming this Friday", "Screen Demo")]),
 ("isro launch", "20K+", [("ISRO schedules next satellite launch from Sriharikota", "Science Sample"), ("What the upcoming ISRO mission will study", "Space Demo")]),
 ("christmas holidays", "20K+", [("Christmas holidays: school winter break dates across states", "Demo Daily"), ("Bank holidays in December: full list", "Sample Finance")]),
 ("premier league", "20K+", [("Premier League: title race tightens after weekend results", "Football Sample"), ("Premier League table and fixtures this week", "Demo Sports")]),
 ("ssc result", "20K+", [("SSC result declared: steps to check scorecard", "Jobs Sample"), ("SSC cut-off marks released for tier 1", "Demo Careers")]),
 ("winter recipes", "10K+", [("Five warming winter recipes to try this season", "Food Sample")]),
]
def item(title, traffic, news):
    n = ''.join(f"<ht:news_item><ht:news_item_title>{html.escape(t)}</ht:news_item_title><ht:news_item_url>https://example.com/{i}</ht:news_item_url><ht:news_item_source>{s}</ht:news_item_source></ht:news_item>" for i,(t,s) in enumerate(news))
    return f"<item><title>{title}</title><ht:approx_traffic>{traffic}</ht:approx_traffic><link>https://trends.google.com/trending/rss?geo=IN</link><pubDate>{now}</pubDate>{n}</item>"
open(os.path.join(D,'trends.xml'),'w').write('<?xml version="1.0"?><rss xmlns:ht="https://trends.google.com/trending/rss" version="2.0"><channel><title>Daily Search Trends</title>' + ''.join(item(*t) for t in trends) + '</channel></rss>')

sections = {
 'top': [("Parliament winter session: key bills listed for this week","Demo Nation"),("India vs South Africa: series on the line in decider","Sample Sports Daily"),("Gold rate today moves with global cues","Demo Business Times")],
 'nation': [("Delhi AQI turns very poor; schools told to shift outdoor activities","City Sample Post"),("Delhi air quality worsens, GRAP stage tightened","Demo Metro"),("Delhi pollution: AQI very poor across several stations","Sample Express"),("Railways announce special trains for holiday rush","Demo Rail News"),("Special trains for winter holiday rush announced by Railways","Sample Travel")],
 'world': [("Global leaders meet for climate finance talks","Demo World"),("Climate finance talks open with focus on developing nations","Sample Globe")],
 'business': [("Sensex, Nifty open higher on positive global cues","Market Sample"),("Sensex Nifty open higher; banking stocks lead","Demo Investor"),("Upcoming IPOs: three issues open this week","Sample Capital"),("Rupee opens flat against US dollar","Demo Forex")],
 'technology': [("New AI features roll out to messaging app users in India","Tech Sample"),("Messaging app adds AI features for Indian users","Gadget Demo"),("Flagship smartphone launches in India with new camera","Phone Sample")],
 'entertainment': [("Big-budget film crosses milestone at box office","Showbiz Sample"),("Box office: big-budget film crosses milestone in week two","Screen Demo"),("OTT releases this week: thriller series and family drama","Stream Sample")],
 'sports': [("India vs South Africa: decider preview and probable XI","Cricket Wire Demo"),("Premier League: leaders held to draw","Football Sample"),("Hockey India League schedule announced","Demo Sports")],
 'science': [("ISRO readies satellite for launch later this month","Science Sample"),("ISRO satellite launch: mission details explained","Space Demo")],
 'health': [("Doctors advise caution as winter respiratory cases rise","Health Sample"),("Winter respiratory infections rise; doctors share tips","Demo Wellness")],
 'search': [("Latest coverage roundup for trending topic","Search Sample"),("What we know so far about the trending story","Search Demo")],
}
def nitem(t,s,i):
    desc = html.escape(f'<ol><li><a href="https://example.com/r{i}">{t} — analysis</a>&nbsp;&nbsp;<font color="#6f6f6f">Related Demo</font></li></ol>')
    return f"<item><title>{html.escape(t)} - {s}</title><link>https://example.com/n{i}</link><guid>n{i}</guid><pubDate>{now}</pubDate><description>{desc}</description><source url=\"https://example.com\">{s}</source></item>"
for k,v in sections.items():
    name = 'news-top.xml' if k=='top' else f'news-{k}.xml'
    open(os.path.join(D,name),'w').write('<?xml version="1.0"?><rss version="2.0"><channel><title>Google News</title>' + ''.join(nitem(t,s,f"{k}{i}") for i,(t,s) in enumerate(v)) + '</channel></rss>')
print('fixtures written')
