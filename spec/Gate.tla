---- MODULE Gate ----
EXTENDS Naturals
CONSTANTS Resend, Reply, Bound, Closed, Expiry
VARIABLES key, denied, asked, granted, admit, proof, trust, stranger, ended, left, late, rejoins
v == <<key,denied,asked,granted,admit,proof,trust,stranger,ended,left,late,rejoins>>
\* One member with the key, one guest without it, one stranger who only has the link.
Init == /\ key=FALSE /\ denied=FALSE /\ asked=FALSE /\ granted="none" /\ admit=FALSE
        /\ proof=[to \in {"guest","member"} |-> FALSE] /\ trust=[by \in {"guest","member"} |-> FALSE]
        /\ stranger=FALSE /\ ended=FALSE /\ left=FALSE /\ late=FALSE /\ rejoins=0
Other(one) == IF one="guest" THEN "member" ELSE "guest"
Live == ~ended /\ ~left
Knock == /\ Live /\ ~key /\ ~denied /\ ~trust["member"]
         /\ IF granted="guest" THEN admit'=(admit \/ Resend) /\ UNCHANGED asked
            ELSE asked'=(granted="none") /\ UNCHANGED admit
         /\ UNCHANGED <<key,denied,granted,proof,trust,stranger,ended,left,late,rejoins>>
Allow == /\ Live /\ asked /\ granted="none" /\ granted'="guest" /\ admit'=TRUE /\ asked'=FALSE
         /\ UNCHANGED <<key,denied,proof,trust,stranger,ended,left,late,rejoins>>
Refuse == /\ Live /\ asked /\ granted="none" /\ denied'=TRUE /\ asked'=FALSE
          /\ UNCHANGED <<key,granted,admit,proof,trust,stranger,ended,left,late,rejoins>>
Admit == /\ ~left /\ admit /\ admit'=FALSE /\ key'=TRUE
         /\ UNCHANGED <<denied,asked,granted,proof,trust,stranger,ended,left,late,rejoins>>
Greet(to) ==
         /\ Live /\ key /\ ~trust[Other(to)] /\ ~proof[to] /\ proof'=[proof EXCEPT ![to]=TRUE]
         /\ UNCHANGED <<key,denied,asked,granted,admit,trust,stranger,ended,left,late,rejoins>>
\* A proof from a device that is not yet sure of the receiver gets a proof back.
Prove(at) ==
         /\ Live /\ key /\ proof[at] /\ trust'=[trust EXCEPT ![at]=TRUE]
         /\ proof'=[proof EXCEPT ![at]=FALSE, ![Other(at)]=(proof[Other(at)] \/ (Reply /\ ~trust[Other(at)]))]
         /\ UNCHANGED <<key,denied,asked,granted,admit,stranger,ended,left,late,rejoins>>
Lose == /\ (admit \/ proof["guest"] \/ proof["member"])
        /\ admit'=FALSE /\ proof'=[to \in {"guest","member"} |-> FALSE]
        /\ UNCHANGED <<key,denied,asked,granted,trust,stranger,ended,left,late,rejoins>>
\* The stranger returns a proof that the member made for somebody else.
Replay == /\ ~Bound /\ Live /\ stranger'=TRUE
          /\ UNCHANGED <<key,denied,asked,granted,admit,proof,trust,ended,left,late,rejoins>>
Rejoin == /\ Live /\ rejoins<2 /\ rejoins'=rejoins+1 /\ asked'=FALSE /\ granted'="none" /\ admit'=FALSE
          /\ proof'=[to \in {"guest","member"} |-> FALSE] /\ trust'=[by \in {"guest","member"} |-> FALSE]
          /\ UNCHANGED <<key,denied,stranger,ended,left,late>>
End == /\ ~ended /\ ended'=TRUE /\ UNCHANGED <<key,denied,asked,granted,admit,proof,trust,stranger,left,late,rejoins>>
HearEnd == /\ ended /\ ~left /\ trust["guest"] /\ left'=TRUE
           /\ UNCHANGED <<key,denied,asked,granted,admit,proof,trust,stranger,ended,late,rejoins>>
RunOut == /\ Expiry /\ ended /\ ~left /\ left'=TRUE
          /\ UNCHANGED <<key,denied,asked,granted,admit,proof,trust,stranger,ended,late,rejoins>>
Content == /\ trust["member"] /\ trust["guest"] /\ (~Closed \/ ~ended) /\ late'=(late \/ ended)
           /\ UNCHANGED <<key,denied,asked,granted,admit,proof,trust,stranger,ended,left,rejoins>>
Next == Knock \/ Allow \/ Refuse \/ Admit \/ Greet("guest") \/ Greet("member") \/ Prove("guest") \/ Prove("member") \/
        Lose \/ Replay \/ Rejoin
        \/ End \/ HearEnd \/ RunOut \/ Content \/ UNCHANGED v
Spec == /\ Init /\ [][Next]_v /\ WF_v(Knock) /\ WF_v(Greet("guest")) /\ WF_v(Greet("member")) /\ WF_v(RunOut)
        /\ SF_v(Allow) /\ SF_v(Admit) /\ SF_v(Prove("guest")) /\ SF_v(Prove("member"))
In == trust["guest"] /\ trust["member"]
Safe == /\ ~stranger /\ ~late /\ (trust["guest"] \/ trust["member"] => key)
        /\ (key => ~denied)
Joining == <>(In \/ denied \/ ended)
Ending == ended ~> left
Witness == ~(In /\ rejoins=2)
====
