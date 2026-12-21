#include "Scheduler.h"

#include <cmath>
#include <limits>
#include <vector>

namespace vsreact
{

void Scheduler::setTimer (int id, int ms)
{
    deadlines[id] = juce::Time::getMillisecondCounterHiRes() + ms;
    scheduleNext();
}

void Scheduler::clearTimer (int id)
{
    if (deadlines.erase (id) != 0)
        scheduleNext();
}

void Scheduler::clear()
{
    deadlines.clear();
    nextWake = -1.0;
    stopTimer();
}

void Scheduler::scheduleNext()
{
    if (dispatching)
        return;

    if (deadlines.empty())
    {
        nextWake = -1.0;
        stopTimer();
        return;
    }

    // A single distant timeout used to wake every editor 250 times/sec.
    auto first = deadlines.begin()->second;
    for (const auto& entry : deadlines)
        first = juce::jmin (first, entry.second);

    if (first != nextWake)
    {
        nextWake = first;
        const auto delay = std::ceil (first - juce::Time::getMillisecondCounterHiRes());
        startTimer ((int) juce::jlimit (1.0, (double) std::numeric_limits<int>::max(), delay));
    }
}

void Scheduler::checkNow()
{
    nextWake = -1.0;
    dispatching = true;
    const auto now = juce::Time::getMillisecondCounterHiRes();

    std::vector<int> due;

    for (const auto& [id, deadline] : deadlines)
        if (deadline <= now)
            due.push_back (id);

    // Recheck each ID: an earlier callback may have cancelled a sibling.
    for (const auto id : due)
    {
        const auto it = deadlines.find (id);
        if (it != deadlines.end() && it->second <= now)
        {
            deadlines.erase (it);
            if (onFire != nullptr)
                onFire (id);
        }
    }

    dispatching = false;
    scheduleNext();
}

} // namespace vsreact
