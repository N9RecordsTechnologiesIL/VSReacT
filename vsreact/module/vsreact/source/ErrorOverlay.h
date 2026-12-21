#pragma once

#include <juce_gui_basics/juce_gui_basics.h>

namespace vsreact
{

/** Keep a bundle failure readable even in a small editor. */
class ErrorOverlay final : public juce::Component, private juce::Timer
{
public:
    ErrorOverlay()
    {
        setOpaque (true);
        setFocusContainerType (FocusContainerType::keyboardFocusContainer);
        setTitle ("VSReacT JavaScript error");

        details.setTitle ("Error message and stack trace");
        details.setMultiLine (true, true);
        details.setReadOnly (true);
        details.setCaretVisible (false);
        details.setScrollbarsShown (true);
        details.setIndents (10, 8);
        details.setFont (juce::FontOptions { juce::Font::getDefaultMonospacedFontName(), 14.0f, 0 });
        details.setColour (juce::TextEditor::backgroundColourId, juce::Colour (0xff111215));
        details.setColour (juce::TextEditor::outlineColourId, juce::Colour (0xff45454a));
        details.setColour (juce::TextEditor::focusedOutlineColourId, accent);
        details.setColour (juce::TextEditor::textColourId, juce::Colour (0xfff3f0ea));
        details.setColour (juce::TextEditor::highlightColourId, juce::Colour (0xff853338));
        details.setColour (juce::TextEditor::highlightedTextColourId, juce::Colours::white);
        addAndMakeVisible (details);

        copy.setColour (juce::TextButton::buttonColourId, accent);
        copy.setColour (juce::TextButton::textColourOffId, juce::Colour (0xff151417));
        copy.onClick = [this]
        {
            juce::SystemClipboard::copyTextToClipboard (details.getText());
            copy.setButtonText ("Copied");
            startTimer (1800);
        };
        addAndMakeVisible (copy);
    }

    void show (const juce::String& message, const juce::String& stack)
    {
        resetCopyLabel();
        details.setText (message + (stack.isEmpty() ? juce::String() : "\n\n" + stack),
                         juce::dontSendNotification);
        details.setCaretPosition (0);
        details.scrollEditorToPositionCaret (20, 20);
        setVisible (true);
        toFront (false);
    }

    void resized() override
    {
        auto area = getLocalBounds().reduced (padding());
        auto head = area.removeFromTop (32);
        copy.setBounds (head.removeFromRight (juce::jmin (102, head.getWidth() / 2)));
        area.removeFromTop (padding());
        details.setBounds (area);
    }

    void paint (juce::Graphics& g) override
    {
        g.fillAll (juce::Colour (0xff1d1d21));
        g.setColour (accent);
        g.fillRect (0, 0, getWidth(), 3);
        g.setFont (juce::FontOptions { getWidth() < 380 ? 16.0f : 19.0f, juce::Font::bold });
        auto title = getLocalBounds().reduced (padding()).removeFromTop (32);
        title.setRight (copy.getX() - 8);
        g.drawFittedText (getWidth() < 320 ? "JS error" : "JavaScript error", title,
                          juce::Justification::centredLeft, 1);
    }

private:
    int padding() const { return getWidth() < 400 || getHeight() < 200 ? 10 : 18; }

    void timerCallback() override { resetCopyLabel(); }

    void resetCopyLabel()
    {
        stopTimer();
        copy.setButtonText ("Copy details");
    }

    const juce::Colour accent { 0xffff8791 };
    juce::TextEditor details;
    juce::TextButton copy { "Copy details" };
};

} // namespace vsreact
