"""Read PokerAI sample0 HHEX, format from coffee4tw/poker-hhdb. Python 3."""
from pathlib import Path
from collections import Counter, defaultdict
import sys

def records(path):
    data = path.read_bytes()
    i = 0
    while i < len(data):
        end = i + 2 + data[i]*100 + data[i+1]
        yield data[i+2:end]
        i = end
    assert i == len(data)

def decode(b):
    n = b[10]
    p = 13 + 3*n
    flags = b[p]
    assert flags < 4
    p += 1 + n*(3-(flags>>1))
    known = {}
    for _ in range(7):
        mask = b[p]
        p += 1
        if mask >= 128:
            break
        k = mask//10
        known[mask%10] = b[p:p+k]
        p += k
    board = []
    for _ in range(5):
        c = b[p]
        p += 1
        if c == 100:
            break
        board.append(c)
    streets = []
    for _ in range(5):
        actions = []
        count = b[p]
        p += 1
        for _ in range(count):
            seat, act = divmod(b[p]^128, 16)
            p += 1
            amount = 0
            if act in (6,7,8,14):
                width = 3-(flags&1)
                amount = int.from_bytes(b[p:p+width],'big')
                p += width
            if act <= 9:
                actions.append((seat,act,amount))
        streets.append(actions)
    assert p == len(b)
    return b[12]-1, board, known, streets

def audit(b, groups):
    btn, board, known, (pre, flop, turn, river, _) = decode(b)
    if len(pre)<5 or [a for _,a,_ in pre[:2]] != [1,0]:
        return
    sb, bb = pre[0][0], pre[1][0]
    if len({btn,sb,bb})!=3:
        return
    # Folds up to BTN, then open, SB folds, first decision by BB.
    i = 2
    while i<len(pre) and pre[i][1]==4:
        i += 1
    if i+2>=len(pre) or pre[i][:2]!=(btn,8) or pre[i+1][:2]!=(sb,4) or pre[i+2][0]!=bb:
        return
    size = pre[i][2]
    action = pre[i+2][1]
    if action not in (4,6,8):
        return
    if '--turn' in sys.argv:
        checks = [(bb,5,0),(btn,5,0)]
        if (size == 300 and pre[i+2] == (bb,6,200) and flop == checks
                and turn and turn[0][0] == bb and turn[0][1] in (5,7) and len(board)>=4):
            print(b[11], int(turn[0][1]==7), *board[:4])
        return
    for label in ['all'] + (['3bb'] if size==300 else []):
        g = groups[b[11],label]
        g[{4:'fold',6:'call',8:'raise'}[action]] += 1
        check = [(bb,5,0),(btn,5,0)]
        if action!=6 or pre[i+2][2]!=size-100 or flop!=check or turn!=check or not river:
            continue
        seat, act, bet = river[0]
        if seat!=bb or act not in (5,7) or len(board)!=5:
            continue
        texture = 'paired' if len({c//4 for c in board})<5 else 'unpaired'
        g[texture] += 1
        if label == '3bb' and '--boards' in sys.argv:
            print(*board)
        if act==7:
            g['bet'] += 1
            g[texture+'_bet'] += 1
            pot = size*2+50  # before rake, NL50/100
            g['small' if 2*bet<=pot else 'medium' if bet<pot else 'pot+'] += 1
            g['shown'] += len(known.get(bb,[]))==2
            g['near_pot'] += bet*100 >= pot*95

if __name__=='__main__':
    groups = defaultdict(Counter)
    counts = Counter()
    for seats in (6,9):
        path = Path(sys.argv[1])/f'pokerai.org.sample0_1_{seats}_w8.hhex'
        for b in records(path):
            assert b[1]==1 and b[10]==seats
            counts[b[11]]+=1
            if b[11] in (7,8):
                audit(b,groups)
    if "--boards" in sys.argv or "--turn" in sys.argv:
        sys.exit(0)
    print(sum(counts.values()),counts)
    for k,g in sorted(groups.items()):
        print(k,dict(g))
